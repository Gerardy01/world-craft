import Phaser from 'phaser';
import type { HeldEquipmentData } from '../items/equipmentData';
import { HeldSparkle } from './HeldSparkle';
import { createHitEffect, loadHitEffect, type HitEffect, type Point } from './hitEffects';

/** What a character holds: its picture, with what its data says it shows besides that. */
export class HeldItem {
  private readonly picture: Phaser.GameObjects.Image;
  private readonly sparkle?: HeldSparkle;
  private readonly hitEffect?: HitEffect;

  /** Puts it in `hand`, this far from its joint and turned by `angle`. */
  constructor(
    scene: Phaser.Scene,
    hand: Phaser.GameObjects.Container,
    item: HeldEquipmentData,
    length: number,
    angle: number,
  ) {
    const picture = scene.add.image(0, length, item.image).setName(item.name).setRotation(angle);
    picture.setOrigin(item.grip.x / picture.width, item.grip.y / picture.height);
    this.picture = picture;
    // Behind the hand
    hand.addAt(picture, 0);

    // A pixel of the image, from the one that is held on to
    const fromGrip = ({ x, y }: Point) => new Phaser.Math.Vector2(x + 0.5 - item.grip.x, y + 0.5 - item.grip.y);
    if (item.sparkle) {
      this.sparkle = new HeldSparkle(scene, item.sparkle, (pixel) =>
        fromGrip(pixel).rotate(angle).add({ x: 0, y: length }),
      );
      hand.add(this.sparkle.picture);
    }
    if (item.hitEffect) {
      this.hitEffect = createHitEffect(scene, item.hitEffect, (pixel) => {
        const { x, y } = fromGrip(pixel);
        return picture.getWorldTransformMatrix().transformPoint(x, y);
      });
      // Also when the whole character is taken away
      picture.once(Phaser.GameObjects.Events.DESTROY, () => this.hitEffect?.destroy());
    }
  }

  /** Call from a scene's `preload`. */
  static load(scene: Phaser.Scene, { image, sparkle, hitEffect }: HeldEquipmentData): void {
    scene.load.image(image, image);
    if (sparkle) HeldSparkle.load(scene, sparkle);
    if (hitEffect) loadHitEffect(scene, hitEffect);
  }

  /** The player hits at `target`. */
  hit(target: Point): void {
    this.hitEffect?.start(target);
  }

  /** Call every frame, once the hand has its pose. `time` is in ms, and only goes up. */
  animate(time: number): void {
    this.sparkle?.animate(time);
    this.hitEffect?.update();
  }

  setTint(color: number): void {
    this.picture.setTint(color);
    this.sparkle?.picture.setTint(color);
  }

  destroy(): void {
    this.picture.destroy();
    this.sparkle?.picture.destroy();
  }
}
