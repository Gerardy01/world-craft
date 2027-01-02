import Phaser from 'phaser';
import type { BackMotion } from '../items/equipmentData';

/** What a character is doing, as far as what it wears moves along with that. */
export interface WornPose {
  /** From 0 (standing) to 1 (at full speed). */
  walking: number;
  /** From 0 (on the ground) to 1 (in the air). */
  airborne: number;
  /** From 0 (going up at full speed) to 1 (falling). */
  falling: number;
  /** In ms. */
  idleTime: number;
  /** From 1, when jumping in the air, back to 0 a moment later. */
  boost: number;
}

/** Time for one flap while in the air, in ms. */
const FLAP_TIME = 300;

/** Half folded on the ground, and beating in the air. */
function flap({ airborne, idleTime, boost }: WornPose): number {
  // Down hard, then back up
  if (boost > 0) return Math.cos(boost * Math.PI * 2) * 0.75;
  const resting = -0.2 + Math.sin(idleTime / 500) * 0.07;
  const beating = Math.sin((idleTime / FLAP_TIME) * Math.PI * 2) * 0.4;
  return Phaser.Math.Linear(resting, beating, airborne);
}

/** Blown away from the back: by walking, and more so by falling. */
function hang({ walking, airborne, falling, idleTime, boost }: WornPose): number {
  const blown = Phaser.Math.Linear(walking * 0.6, Phaser.Math.Linear(0.25, 1.25, falling), airborne);
  const flutter = Math.sin(idleTime / 90) * (walking + airborne) * 0.08;
  const sway = Math.sin(idleTime / 600) * 0.04;
  const gust = Math.sin(boost * Math.PI) * 0.6;
  return blown + flutter + sway + gust;
}

/** How far something on the back is turned, in radians, for each way to move. Positive is up. */
export const BACK_MOTIONS: Record<BackMotion, (pose: WornPose) => number> = { flap, hang };
