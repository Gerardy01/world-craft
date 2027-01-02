import Phaser from 'phaser';
import type { HitEffectData } from '../items/equipmentData';

/** A position in the world, in pixels. */
export interface Point {
  x: number;
  y: number;
}

/**
 * Something an item shows when the player who wears it hits. For a new kind, add its
 * settings to HitEffectData and its class to `createHitEffect`.
 */
export interface HitEffect {
  /** The player hits at `target`. */
  start(target: Point): void;
  /** Call every frame, with where on the item it comes from. */
  update(from: Point): void;
  destroy(): void;
}

/** Each frame in the image of a stream is a square of this size, in pixels. */
const PUFF_SIZE = 16;
/** How long a stream keeps coming after a hit, in ms. Shorter than the time between two hits. */
const STREAM_TIME = 150;
/** Time between two puffs of it, in ms. */
const PUFF_GAP = 7;
/** How long a puff takes to get to the target, in ms. */
const FLIGHT_TIME = 190;
/** How far from the middle of the target puffs end up, in pixels. */
const SPREAD = 6;
/** What comes off the target: how many puffs for each hit, and how long those last, in ms. */
const BURST_COUNT = 6;
const BURST_TIME = 320;

/** A stream of puffs to the target, like breathing fire, and some that come off it. */
class StreamEffect implements HitEffect {
  private readonly scene: Phaser.Scene;
  private readonly stream: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly burst: Phaser.GameObjects.Particles.ParticleEmitter;
  private target: Point = { x: 0, y: 0 };
  /** On the clock of the scene, in ms: when the next puff comes, when the last one does, and when the first arrives. */
  private nextPuffAt = 0;
  private endsAt = 0;
  private burstAt = Infinity;

  constructor(scene: Phaser.Scene, { image }: HitEffectData) {
    this.scene = scene;
    // Every player with this item has the same one.
    if (!scene.anims.exists(image)) {
      scene.anims.create({ key: image, frames: scene.anims.generateFrameNumbers(image), duration: FLIGHT_TIME });
    }
    const spread = () => Phaser.Math.Between(-SPREAD, SPREAD);
    this.burst = scene.add.particles(0, 0, image, {
      emitting: false,
      anim: image,
      lifespan: BURST_TIME,
      speed: { min: 10, max: 45 },
      gravityY: -90,
      alpha: { start: 1, end: 0 },
    });
    this.stream = scene.add.particles(0, 0, image, {
      emitting: false,
      anim: image,
      lifespan: FLIGHT_TIME,
      moveToX: { onEmit: () => this.target.x + spread() },
      moveToY: { onEmit: () => this.target.y + spread() },
      scale: { start: 0.5, end: 1.4 },
      rotate: { min: 0, max: 360 },
    });
  }

  start(target: Point): void {
    const { now } = this.scene.time;
    this.target = target;
    this.nextPuffAt = Math.max(this.nextPuffAt, now);
    this.endsAt = now + STREAM_TIME;
    this.burstAt = now + FLIGHT_TIME;
  }

  update(from: Point): void {
    const { now } = this.scene.time;
    for (; this.nextPuffAt <= Math.min(now, this.endsAt); this.nextPuffAt += PUFF_GAP) {
      const puff = this.stream.emitParticleAt(from.x, from.y);
      // Those since the last frame are on their way already. Else they would be one clump.
      const late = Math.min(now - this.nextPuffAt, FLIGHT_TIME - 1);
      puff?.update(late, late / 1000, []);
    }
    if (now < this.burstAt) return;
    this.burstAt = Infinity;
    this.burst.emitParticleAt(this.target.x, this.target.y, BURST_COUNT);
  }

  destroy(): void {
    this.stream.destroy();
    this.burst.destroy();
  }
}

/** Loads the image of a hit effect. Call from a scene's `preload`. */
export function loadHitEffect(scene: Phaser.Scene, { image }: HitEffectData): void {
  scene.load.spritesheet(image, image, { frameWidth: PUFF_SIZE, frameHeight: PUFF_SIZE });
}

/** Factory: turns the data of a hit effect into the object that shows it. */
export function createHitEffect(scene: Phaser.Scene, data: HitEffectData): HitEffect {
  switch (data.type) {
    case 'stream':
      return new StreamEffect(scene, data);
  }
}
