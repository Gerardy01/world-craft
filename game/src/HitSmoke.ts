import Phaser from 'phaser';

/** Four frames next to each other, from a fresh puff to one falling apart. */
const SMOKE = 'effects/smoke.png';
const FRAME_SIZE = 16;
/** How long a puff lasts, in ms. */
const LIFESPAN = 420;
/** How far from the middle of the block puffs can start, in pixels. */
const SPREAD = 11;

/** Loads the image of the smoke. Call from a scene's `preload`. */
export function loadHitSmoke(scene: Phaser.Scene): void {
  scene.load.spritesheet(SMOKE, SMOKE, { frameWidth: FRAME_SIZE, frameHeight: FRAME_SIZE });
}

/** Small puffs of smoke that come off a block when it is hit or placed. */
export class HitSmoke {
  private readonly emitter: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene) {
    const frames = scene.anims.generateFrameNumbers(SMOKE);
    scene.anims.create({ key: SMOKE, frames, duration: LIFESPAN });
    this.emitter = scene.add.particles(0, 0, SMOKE, {
      emitting: false,
      anim: SMOKE,
      lifespan: LIFESPAN,
      speed: { min: 8, max: 32 },
      gravityY: -50,
      alpha: { start: 0.75, end: 0 },
    });
  }

  /** `x` and `y` are the centre of the block, in pixels. */
  puff(x: number, y: number, broken: boolean): void {
    const count = broken ? 9 : 4;
    for (let i = 0; i < count; i++) {
      this.emitter.emitParticleAt(
        x + Phaser.Math.Between(-SPREAD, SPREAD),
        y + Phaser.Math.Between(-SPREAD, SPREAD),
      );
    }
  }
}
