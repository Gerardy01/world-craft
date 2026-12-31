import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { Tile } from './TileInput';
import { createWrenchButton } from './ui/wrenchButton';

/** The wrench on the world lock, for its owner. HTML over the game, like the ones beside names. */
export class LockWrench {
  private readonly scene: Phaser.Scene;
  private readonly button: HTMLButtonElement;
  private tile?: Tile;

  constructor(scene: Phaser.Scene, onPress: () => void) {
    this.scene = scene;
    this.button = createWrenchButton('world lock', onPress);
    this.button.classList.add('on-lock');
    this.button.hidden = true;
    // Behind the buttons and menus, which come later in the page.
    scene.game.canvas.after(this.button);
    // Only once drawn is it known what the camera shows.
    scene.events.on(Phaser.Scenes.Events.RENDER, this.draw, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.RENDER, this.draw, this);
      this.button.remove();
    });
  }

  /** `tile` is where the lock is. Without one there is no wrench. */
  show(tile: Tile | undefined): void {
    this.tile = tile;
    this.button.hidden = !tile;
  }

  private draw(): void {
    if (!this.tile) return;
    const { worldView, zoom } = this.scene.cameras.main;
    const left = ((this.tile.x + 0.5) * TILE_SIZE - worldView.x) * zoom;
    const top = ((this.tile.y + 0.5) * TILE_SIZE - worldView.y) * zoom;
    this.button.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
  }
}
