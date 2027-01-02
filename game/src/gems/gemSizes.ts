import type Phaser from 'phaser';
import type { Dropped } from '../world/DroppedItems';

/** Gems lying around in the world. The server decides where, and merges those in the same tile. */
export interface DroppedGem extends Dropped {
  /** One of GEM_SIZES. */
  value: number;
}

/** What one gem can be worth, from small to large. The server has the same in game/gems/DroppedGems.ts: change both. */
const GEM_SIZES: readonly number[] = [1, 10, 30, 50, 100];

/** A cell for each of GEM_SIZES, in that order, with the gem in the middle: each has its own color, and is larger than the one before. */
const GEMS = 'items/gem-drops.png';
const GEM_CELL = 16;

/** Call from a scene's `preload`. */
export function loadGems(scene: Phaser.Scene): void {
  scene.load.spritesheet(GEMS, GEMS, { frameWidth: GEM_CELL, frameHeight: GEM_CELL });
}

/** A gem to show in the world. */
export function createGemSprite(scene: Phaser.Scene, { value }: DroppedGem): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, GEMS, Math.max(GEM_SIZES.indexOf(value), 0));
}
