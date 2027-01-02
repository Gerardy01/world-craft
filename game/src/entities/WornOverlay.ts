import Phaser from 'phaser';
import type { OverlayData } from '../items/equipmentData';
import type { WornPose } from './backMotions';
import { createHitEffect, loadHitEffect, type HitEffect, type Point } from './hitEffects';

/** The picture of an item's `overlay`, in front of the character that wears it. */
export class WornOverlay {
  readonly picture: Phaser.GameObjects.Image;
  private readonly data: OverlayData;
  private readonly hitEffect?: HitEffect;

  constructor(scene: Phaser.Scene, data: OverlayData) {
    this.data = data;
    this.picture = scene.add.image(0, 0, data.image, 0);
    this.picture.setOrigin(data.root.x / data.width, data.root.y / data.height);
    if (!data.hitEffect) return;
    this.hitEffect = createHitEffect(scene, data.hitEffect);
    this.picture.once(Phaser.GameObjects.Events.DESTROY, () => this.hitEffect?.destroy());
  }

  /** Call from a scene's `preload`. */
  static load(scene: Phaser.Scene, { image, width, height, hitEffect }: OverlayData): void {
    scene.load.spritesheet(image, image, { frameWidth: width, frameHeight: height });
    if (hitEffect) loadHitEffect(scene, hitEffect);
  }

  /** The player hits at `target`. */
  hit(target: Point): void {
    this.hitEffect?.start(target);
  }

  /** Keeps it upright at the `neck` of the player, wherever they lean. */
  animate(neck: { x: number; y: number }, { idleTime, boost }: WornPose): void {
    const { frames, frameTime, above, float, growth } = this.data;
    this.picture.setFrame(Math.floor(idleTime / frameTime) % frames, false, false);
    this.picture.setPosition(neck.x, neck.y - above + Math.sin(idleTime / 500) * float);
    this.picture.setScale(1 + Math.sin(boost * Math.PI) * growth);
    this.hitEffect?.update(this.toWorld(this.data.hitEffect!.from));
  }

  /** Where a pixel of the frames is in the world. */
  private toWorld({ x, y }: Point): Point {
    const { root } = this.data;
    return this.picture.getWorldTransformMatrix().transformPoint(x - root.x, y - root.y);
  }
}
