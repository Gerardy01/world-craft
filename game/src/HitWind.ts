import type Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { Tile } from './TileInput';

/** Four frames next to each other of a gust that blows to the right, sweeping downwards. */
const WIND = 'effects/wind.png';
/** How long a gust lasts, in ms. */
const DURATION = 200;

/** Loads the image of the wind. Call from a scene's `preload`. */
export function loadHitWind(scene: Phaser.Scene): void {
  scene.load.spritesheet(WIND, WIND, { frameWidth: TILE_SIZE, frameHeight: TILE_SIZE });
}

/** The gust of wind where a player hits, whether or not there is anything. */
export class HitWind {
  private readonly gusts: Phaser.GameObjects.Group;

  /** Gusts are drawn over everything created before this. */
  constructor(scene: Phaser.Scene) {
    scene.anims.create({ key: WIND, frames: scene.anims.generateFrameNumbers(WIND), duration: DURATION });
    this.gusts = scene.add.group();
  }

  /** `from` is the middle of whoever hits, in pixels. In their own tile it blows the way they face. */
  blow(tile: Tile, from: { x: number; y: number }, facing: 1 | -1): void {
    const x = (tile.x + 0.5) * TILE_SIZE;
    const y = (tile.y + 0.5) * TILE_SIZE;
    const isOwnTile = Math.abs(x - from.x) < TILE_SIZE / 2 && Math.abs(y - from.y) < TILE_SIZE / 2;
    const angle = isOwnTile ? Math.atan2(0, facing) : Math.atan2(y - from.y, x - from.x);

    const gust: Phaser.GameObjects.Sprite = this.gusts.get(x, y, WIND);
    gust.setActive(true).setVisible(true).setRotation(angle);
    // Turned around, it would sweep upwards.
    gust.setFlipY(Math.abs(angle) > Math.PI / 2);
    gust.play(WIND);
    gust.once('animationcomplete', () => this.gusts.killAndHide(gust));
  }
}
