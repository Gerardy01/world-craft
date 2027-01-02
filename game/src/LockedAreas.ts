import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { AreaLockInfo } from './net/protocol';
import type { AreaLocks } from './world/AreaLocks';

/** For where the player may build, and where not. */
const OPEN_COLOR = 0x5dff7a;
const CLOSED_COLOR = 0xff5a4d;
/** Where the dashes start along the side of a tile, in pixels. Spread so that they go on evenly in the next tile. */
const DASH_STARTS = [4, 20];
const DASH_LENGTH = 8;
const DASH_WIDTH = 2;
/** How long a lock is filled in after it changed, in ms. */
const HIGHLIGHT_TIME = 2500;

/** Draws a dashed line around what each lock for a part of the world covers, and fills that in when asked to. */
export class LockedAreas {
  private readonly scene: Phaser.Scene;
  private readonly locks: AreaLocks;
  private readonly worldWidth: number;
  private readonly mayBuild: (lock: AreaLockInfo) => boolean;
  private readonly container: Phaser.GameObjects.Container;
  /** One per lock, with where it is in pixels. */
  private areas: { graphics: Phaser.GameObjects.Graphics; bounds: Phaser.Geom.Rectangle }[] = [];
  private filled = false;
  /** The one that changed just now. */
  private highlighted?: { x: number; y: number; end: Phaser.Time.TimerEvent };

  constructor(
    scene: Phaser.Scene,
    locks: AreaLocks,
    worldWidth: number,
    mayBuild: (lock: AreaLockInfo) => boolean,
  ) {
    this.scene = scene;
    this.locks = locks;
    this.worldWidth = worldWidth;
    this.mayBuild = mayBuild;
    this.container = scene.add.container();
  }

  /** Call every frame: only those in view are worth the time to draw. */
  update(worldView: Phaser.Geom.Rectangle): void {
    for (const { graphics, bounds } of this.areas) {
      graphics.setVisible(Phaser.Geom.Intersects.RectangleToRectangle(bounds, worldView));
    }
  }

  /** Fills in all of them, or only one that changed just now. */
  setFilled(filled: boolean): void {
    this.filled = filled;
    this.draw();
  }

  /** Fills in the one at this tile for a moment. */
  highlight(x: number, y: number): void {
    this.highlighted?.end.remove();
    const end = this.scene.time.delayedCall(HIGHLIGHT_TIME, () => {
      this.highlighted = undefined;
      this.draw();
    });
    this.highlighted = { x, y, end };
    this.draw();
  }

  /** Call when any of the locks, or what the player may do there, is different. */
  draw(): void {
    this.container.removeAll(true);
    this.areas = this.locks.all.map((lock) => this.drawArea(lock));
  }

  private drawArea(lock: AreaLockInfo): (typeof this.areas)[number] {
    const graphics = this.scene.make.graphics({}, false);
    this.container.add(graphics);
    const color = this.mayBuild(lock) ? OPEN_COLOR : CLOSED_COLOR;
    const filled = this.filled || (this.highlighted?.x === lock.x && this.highlighted.y === lock.y);
    const tiles = lock.tiles.map((tile) => ({ x: tile % this.worldWidth, y: Math.floor(tile / this.worldWidth) }));
    if (filled) {
      graphics.fillStyle(color, 0.16);
      for (const { x, y } of tiles) graphics.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
    graphics.fillStyle(color, 0.85);
    for (const { x, y } of tiles) this.drawEdges(graphics, lock, x, y);

    const [xs, ys] = [tiles.map(({ x }) => x), tiles.map(({ y }) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, height] = [Math.max(...xs) + 1 - left, Math.max(...ys) + 1 - top];
    const bounds = new Phaser.Geom.Rectangle(
      left * TILE_SIZE,
      top * TILE_SIZE,
      width * TILE_SIZE,
      height * TILE_SIZE,
    );
    return { graphics, bounds };
  }

  /** The dashes on the sides of a tile where the area ends. On the inside, so that those of areas next to each other both show. */
  private drawEdges(graphics: Phaser.GameObjects.Graphics, lock: AreaLockInfo, x: number, y: number): void {
    const isOutside = (dx: number, dy: number) => this.locks.findCovering(x + dx, y + dy) !== lock;
    const [left, top] = [x * TILE_SIZE, y * TILE_SIZE];
    const end = TILE_SIZE - DASH_WIDTH;
    for (const start of DASH_STARTS) {
      if (isOutside(0, -1)) graphics.fillRect(left + start, top, DASH_LENGTH, DASH_WIDTH);
      if (isOutside(0, 1)) graphics.fillRect(left + start, top + end, DASH_LENGTH, DASH_WIDTH);
      if (isOutside(-1, 0)) graphics.fillRect(left, top + start, DASH_WIDTH, DASH_LENGTH);
      if (isOutside(1, 0)) graphics.fillRect(left + end, top + start, DASH_WIDTH, DASH_LENGTH);
    }
  }
}
