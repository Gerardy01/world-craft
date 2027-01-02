import type Phaser from 'phaser';
import type { SparkleData } from '../items/equipmentData';
import type { Point } from './hitEffects';

/** The `sparkle` of a held item: a star that twinkles on one spot of it after the other. */
export class HeldSparkle {
  readonly picture: Phaser.GameObjects.Image;
  private readonly data: SparkleData;
  /** Where the spots are, from the joint of the hand. */
  private readonly spots: readonly Point[];

  /** `place` tells where a pixel of the held image is, from that joint. */
  constructor(scene: Phaser.Scene, data: SparkleData, place: (pixel: Point) => Point) {
    this.data = data;
    this.spots = data.points.map(place);
    this.picture = scene.add.image(0, 0, data.image, 0).setVisible(false);
  }

  /** Call from a scene's `preload`. */
  static load(scene: Phaser.Scene, { image, size }: SparkleData): void {
    scene.load.spritesheet(image, image, { frameWidth: size, frameHeight: size });
  }

  /** `time` is in ms, and only goes up. */
  animate(time: number): void {
    const { frames, frameTime, pause } = this.data;
    const twinkle = frames * frameTime + pause;
    const spot = this.spots[Math.floor(time / twinkle) % this.spots.length];
    const frame = Math.floor((time % twinkle) / frameTime);
    this.picture.setVisible(frame < frames);
    if (frame < frames) this.picture.setFrame(frame, false, false).setPosition(spot.x, spot.y);
  }
}
