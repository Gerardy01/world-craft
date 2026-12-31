import type Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { PlayerInfo, PlayerPosition } from './net/protocol';
import { getPlayerBox } from './world/playerBox';
import { overlapsTile } from './world/reach';
import { Character } from './entities/Character';
import { toSpriteCentre } from './entities/Player';
import { createNameLabel, placeNameLabel } from './NameLabel';

/**
 * The others are shown where they were this long ago, in ms. Their positions arrive in
 * steps; this way there nearly always is a next one to move smoothly towards.
 */
const SHOW_DELAY = 120;
/** Someone who didn't move for this long, in ms, only starts moving now. */
const STANDING_TIME = 100;
/** Moving up or down slower than this, in pixels per second, counts as standing on something. */
const GROUND_SPEED = 20;
/** Further than this at once, in pixels, is not walking but going back to the door. */
const JUMP_DISTANCE = 4 * TILE_SIZE;

interface RemotePlayer {
  character: Character;
  facing: 1 | -1;
  label: Phaser.GameObjects.Text;
  /** Positions with when they arrived, oldest first. Never empty. */
  steps: { x: number; y: number; time: number }[];
}

/** The other players in the world. */
export class RemotePlayers {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  /** By player id. */
  private readonly players = new Map<number, RemotePlayer>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container();
  }

  add({ id, name, x, y, facing, equipped }: PlayerInfo): void {
    this.remove(id);
    const centre = toSpriteCentre({ x, y });
    const character = new Character(this.scene, centre.x, centre.y);
    character.setEquipped(equipped);
    const label = createNameLabel(this.scene, name);
    placeNameLabel(label, centre);
    this.container.add([character, label]);
    this.players.set(id, { character, facing, label, steps: [{ x, y, time: performance.now() }] });
  }

  remove(id: number): void {
    const player = this.players.get(id);
    if (!player) return;
    player.character.destroy();
    player.label.destroy();
    this.players.delete(id);
  }

  clear(): void {
    for (const id of [...this.players.keys()]) this.remove(id);
  }

  move({ id, x, y, facing }: PlayerPosition): void {
    const player = this.players.get(id);
    if (!player) return;
    const time = performance.now();
    const last = player.steps[player.steps.length - 1];
    if (Math.hypot(x - last.x, y - last.y) > JUMP_DISTANCE) player.steps = [];
    else if (time - last.time > STANDING_TIME) player.steps.push({ ...last, time: time - STANDING_TIME / 2 });
    player.steps.push({ x, y, time });
    player.facing = facing;
  }

  setEquipped(id: number, equipped: number[]): void {
    this.players.get(id)?.character.setEquipped(equipped);
  }

  /** Shows a player hitting or placing something. */
  swing(id: number): void {
    this.players.get(id)?.character.swing();
  }

  /** Shows a player getting hurt, or dying of it. */
  hurt(id: number, died: boolean): void {
    const character = this.players.get(id)?.character;
    if (died) character?.die();
    else character?.hurt();
  }

  /** Call every frame. `delta` is in ms. */
  update(delta: number): void {
    const shownTime = performance.now() - SHOW_DELAY;
    for (const { character, facing, label, steps } of this.players.values()) {
      while (steps.length > 1 && steps[1].time <= shownTime) steps.shift();
      const [from, to = from] = steps;
      const progress = to === from ? 0 : Math.max((shownTime - from.time) / (to.time - from.time), 0);
      const { x, y } = toSpriteCentre({
        x: from.x + (to.x - from.x) * progress,
        y: from.y + (to.y - from.y) * progress,
      });
      character.setPosition(x, y);
      placeNameLabel(label, character);

      // In pixels per second, from one position to the next
      const time = Math.max(to.time - from.time, 1) / 1000;
      const moving = progress > 0;
      const velocityX = moving ? (to.x - from.x) / time : 0;
      const velocityY = moving ? (to.y - from.y) / time : 0;
      const onGround = Math.abs(velocityY) < GROUND_SPEED;
      character.animate({ facing, velocityX, velocityY, onGround }, delta);
    }
  }

  /** Where a player is drawn. */
  getSprite(id: number): { x: number; y: number } | undefined {
    return this.players.get(id)?.character;
  }

  /** Whether anyone is in the way of a block at this tile. */
  isAt(x: number, y: number): boolean {
    return [...this.players.values()].some(({ steps }) =>
      overlapsTile(getPlayerBox(steps[steps.length - 1]), x, y),
    );
  }
}
