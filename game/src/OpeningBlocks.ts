import type { BlockOpening } from './blocks/Block';
import { TILE_SIZE } from './config';
import { overlapsTile, type TileArea } from './world/reach';
import type { World } from './world/World';
import type { WorldTiles } from './WorldTiles';
import type { SoundName } from './Sounds';

/** Time from closed to open, in ms. */
const OPEN_TIME = 140;
/** How long a block stays open after the last player left it, in ms. */
const CLOSE_DELAY = 150;

interface OpenBlock {
  x: number;
  y: number;
  opening: BlockOpening;
  /** From 0 for closed to 1 for open. */
  openness: number;
  /** Time since anyone was in it, in ms. */
  emptyTime: number;
  /** Whether the last one in it was the player themselves. */
  isMine: boolean;
}

/** Opens the blocks with an `opening` for as long as any player is in them. */
export class OpeningBlocks {
  private readonly world: World;
  private readonly tiles: WorldTiles;
  /** The position is of the middle of the block, in pixels. */
  private readonly onSound: (name: SoundName, isMine: boolean, x: number, y: number) => void;
  /** Those that aren't closed, by tile. */
  private readonly open = new Map<string, OpenBlock>();

  constructor(
    world: World,
    tiles: WorldTiles,
    onSound: (name: SoundName, isMine: boolean, x: number, y: number) => void,
  ) {
    this.world = world;
    this.tiles = tiles;
    this.onSound = onSound;
  }

  /** Call every frame, with where the players are drawn, in pixels. `delta` is in ms. */
  update(player: TileArea, others: TileArea[], delta: number): void {
    for (const block of this.open.values()) block.emptyTime += delta;
    for (const other of others) this.enter(other, false);
    this.enter(player, true);

    for (const [key, block] of this.open) {
      const { x, y, opening, isMine } = block;
      const closing = block.emptyTime > CLOSE_DELAY;
      block.openness += ((closing ? -1 : 1) * delta) / OPEN_TIME;
      block.openness = Math.min(Math.max(block.openness, 0), 1);
      const gone = !this.world.getBlock(x, y)?.opening;
      const closed = closing && block.openness === 0;
      this.tiles.setFrame(x, y, gone ? 0 : Math.round(block.openness * (opening.frames - 1)));
      if (!gone && !closed) continue;
      this.open.delete(key);
      if (!gone) this.playSound(opening.closeSound, isMine, x, y);
    }
  }

  private enter(body: TileArea, isMine: boolean): void {
    for (let y = Math.floor(body.top / TILE_SIZE); y * TILE_SIZE < body.bottom; y++) {
      for (let x = Math.floor(body.left / TILE_SIZE); x * TILE_SIZE < body.right; x++) {
        const opening = this.world.getBlock(x, y)?.opening;
        if (!opening || !overlapsTile(body, x, y)) continue;
        const key = `${x},${y}`;
        const block = this.open.get(key);
        // Also when it was about to close.
        if (!block || block.emptyTime > CLOSE_DELAY) this.playSound(opening.openSound, isMine, x, y);
        this.open.set(key, { x, y, opening, openness: block?.openness ?? 0, emptyTime: 0, isMine });
      }
    }
  }

  private playSound(name: SoundName, isMine: boolean, x: number, y: number): void {
    this.onSound(name, isMine, (x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE);
  }
}
