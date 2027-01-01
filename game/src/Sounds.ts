import Phaser from 'phaser';
import { audioContext } from './audioContext';

interface SoundData {
  /** WAV or MP3 in the `public` folder. */
  file: string;
  /** From 0 to 1. */
  volume: number;
  /** How much higher or lower it may sound each time, so that repeating it doesn't get dull. */
  variation?: number;
  /** Not again this soon after, in ms: several at the same moment would only be louder. */
  minGap?: number;
}

/** Every sound effect in the game. */
const SOUNDS = {
  /** With every hit, so soft enough to go with what that lands on. */
  swing: { file: 'sounds/swing.wav', volume: 0.22, variation: 0.12 },
  hit: { file: 'sounds/hit.wav', volume: 0.45, variation: 0.1 },
  shove: { file: 'sounds/shove.wav', volume: 0.5, variation: 0.08 },
  /** On top of that, hitting what a world lock protects. */
  clank: { file: 'sounds/clank.wav', volume: 0.35, variation: 0.04 },
  break: { file: 'sounds/break.wav', volume: 0.6, variation: 0.08 },
  place: { file: 'sounds/place.wav', volume: 0.5, variation: 0.08 },
  pickup: { file: 'sounds/pickup.wav', volume: 0.4, variation: 0.05, minGap: 60 },
  drop: { file: 'sounds/drop.wav', volume: 0.6, variation: 0.06 },
  /** Only for the player themselves, as nothing shows of it in the world. */
  trash: { file: 'sounds/trash.wav', volume: 0.5, variation: 0.06 },
  /** Two players traded. */
  trade: { file: 'sounds/trade.wav', volume: 0.5 },
  jump: { file: 'sounds/jump.wav', volume: 0.25, variation: 0.04 },
  hurt: { file: 'sounds/hurt.wav', volume: 0.4, variation: 0.05 },
  /** The Wilhelm scream, from Wikimedia Commons (File:Wilhelm_Scream.ogg), where it is listed as CC0. */
  die: { file: 'sounds/die.wav', volume: 0.3 },
  /** Being pulled to another player. */
  pull: { file: 'sounds/pull.wav', volume: 0.45, variation: 0.05 },
  /** Blocks that open, see BlockOpening. */
  doorOpen: { file: 'sounds/door-open.wav', volume: 0.4, variation: 0.06 },
  doorClose: { file: 'sounds/door-close.wav', volume: 0.35, variation: 0.06 },
  /** A block being locked or unlocked. */
  latch: { file: 'sounds/latch.wav', volume: 0.5, variation: 0.05 },
  /** A hammer coming down, for everyone in the world. */
  ban: { file: 'sounds/ban.wav', volume: 0.55 },
  /** Someone entering or leaving the world, for everyone in it. */
  door: { file: 'sounds/door.wav', volume: 0.6 },
} satisfies Record<string, SoundData>;

export type SoundName = keyof typeof SOUNDS;

/** How loud what others do is, compared to the player's own sounds. */
const OTHERS_VOLUME = 0.4;

/** Loads the sound effects. Call from a scene's `preload`. */
export function loadSounds(scene: Phaser.Scene): void {
  for (const { file } of Object.values(SOUNDS)) scene.load.audio(file, file);
}

/**
 * A sound for leaving the world: the door again, or being banned. That ends the game and its sound with it, so this
 * plays without the game: call it while that still runs, and what it returns once it is gone.
 */
export function prepareExitSound(game: Phaser.Game, name: SoundName): () => void {
  const { file, volume }: SoundData = SOUNDS[name];
  const buffer: AudioBuffer | undefined = game.cache.audio.get(file);
  return () => {
    if (!buffer) return;
    // Ending the game paused this too
    audioContext.resume().catch(() => {});
    const source = new AudioBufferSourceNode(audioContext, { buffer });
    source.connect(new GainNode(audioContext, { gain: volume })).connect(audioContext.destination);
    source.start();
  };
}

/** Plays the sound effects. */
export class Sounds {
  private readonly scene: Phaser.Scene;
  /** When each was last played, for those with a `minGap`. */
  private readonly playedAt = new Map<SoundName, number>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // Phones can count the page as unfocused while it is being played.
    scene.sound.pauseOnBlur = false;
  }

  play(name: SoundName, volumeScale = 1): void {
    const { sound } = this.scene;
    // They would all wait, and then sound at once.
    if (sound.locked) return;
    const { file, volume, variation = 0, minGap = 0 }: SoundData = SOUNDS[name];
    const now = performance.now();
    if (now - (this.playedAt.get(name) ?? -Infinity) < minGap) return;
    this.playedAt.set(name, now);
    sound.play(file, {
      volume: volume * volumeScale,
      rate: Phaser.Math.FloatBetween(1 - variation, 1 + variation),
    });
  }

  /** For something another player did here, in pixels: only heard when it is in view. */
  playFromOther(name: SoundName, x: number, y: number): void {
    if (this.scene.cameras.main.worldView.contains(x, y)) this.play(name, OTHERS_VOLUME);
  }

  /** For entering the world. After a page load, sound may only start at the first touch: it waits for that. */
  playEntrance(): void {
    const { sound } = this.scene;
    if (sound.locked) sound.once(Phaser.Sound.Events.UNLOCKED, () => this.play('door'));
    else this.play('door');
  }
}
