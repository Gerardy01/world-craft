import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { Tile } from './TileInput';
import { createWrenchButton } from './ui/wrenchButton';
import type { TileAccess } from './world/access';
import type { World } from './world/World';

/** The wrenches on the blocks that one can be used on. HTML over the game, like the ones beside names. */
export class BlockWrenches {
  private readonly scene: Phaser.Scene;
  private readonly world: World;
  private readonly onPress: (tile: Tile) => void;
  /** Those in view, by tile and block. */
  private readonly buttons = new Map<string, HTMLButtonElement>();
  /** What the player may do at a tile. Undefined if the wrench isn't selected. */
  private getAccess?: (x: number, y: number) => TileAccess;

  constructor(scene: Phaser.Scene, world: World, onPress: (tile: Tile) => void) {
    this.scene = scene;
    this.world = world;
    this.onPress = onPress;
    // Only once drawn is it known what the camera shows.
    scene.events.on(Phaser.Scenes.Events.RENDER, this.draw, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.RENDER, this.draw, this);
      this.removeExcept(new Set());
    });
  }

  /** Shows the wrenches for a player with this access at each tile, or without that, none. */
  show(getAccess: ((x: number, y: number) => TileAccess) | undefined): void {
    this.getAccess = getAccess;
  }

  private draw(): void {
    const inView = new Set<string>();
    const { worldView, zoom } = this.scene.cameras.main;
    const toTile = (px: number) => Math.floor(px / TILE_SIZE);
    for (let y = toTile(worldView.top); this.getAccess && y <= toTile(worldView.bottom); y++) {
      for (let x = toTile(worldView.left); x <= toTile(worldView.right); x++) {
        const block = this.world.getBlock(x, y);
        if (!block?.showsWrench(this.getAccess(x, y))) continue;
        const key = `${x},${y},${block.id}`;
        inView.add(key);
        const left = ((x + 0.5) * TILE_SIZE - worldView.x) * zoom;
        const top = ((y + 0.5) * TILE_SIZE - worldView.y) * zoom;
        const button = this.buttons.get(key) ?? this.add(key, block.name, { x, y });
        button.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
      }
    }
    this.removeExcept(inView);
  }

  private add(key: string, name: string, tile: Tile): HTMLButtonElement {
    const button = createWrenchButton(name, () => this.onPress(tile));
    button.classList.add('on-block');
    // Behind the buttons and menus, which come later in the page.
    this.scene.game.canvas.after(button);
    this.buttons.set(key, button);
    return button;
  }

  private removeExcept(keys: Set<string>): void {
    for (const [key, button] of this.buttons) {
      if (keys.has(key)) continue;
      button.remove();
      this.buttons.delete(key);
    }
  }
}
