import type Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { PlayerInfo, PlayerPosition, PlayerStatus, PlayerTag } from './net/protocol';
import { getPlayerBox } from './world/playerBox';
import { overlapsTile, type TileArea } from './world/reach';
import { Character } from './entities/Character';
import { fromSpriteCentre, toSpriteCentre } from './entities/Player';
import { NameLabel } from './NameLabel';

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
  tag: PlayerTag;
  character: Character;
  facing: 1 | -1;
  label: NameLabel;
  /** Positions with when they arrived, oldest first. Never empty. */
  steps: { x: number; y: number; time: number }[];
}

/** The other players in the world. */
export class RemotePlayers {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  /** By player id. */
  private readonly players = new Map<number, RemotePlayer>();
  private wrenchShown = false;
  private readonly onWrench: (id: number) => void;

  /** `onWrench` is for pressing the wrench beside someone's name. */
  constructor(scene: Phaser.Scene, onWrench: (id: number) => void) {
    this.scene = scene;
    this.onWrench = onWrench;
    this.container = scene.add.container();
  }

  add({ id, x, y, facing, equipped, status, name, roleColor, owner, coAdmin }: PlayerInfo): void {
    this.remove(id);
    const centre = toSpriteCentre({ x, y });
    const character = new Character(this.scene, centre.x, centre.y);
    character.setEquipped(equipped);
    const tag = { name, roleColor, owner, coAdmin };
    const label = new NameLabel(this.scene, tag, centre, () => this.onWrench(id));
    label.showWrench(this.wrenchShown);
    label.showStatus(status);
    this.container.add(character);
    this.players.set(id, {
      tag,
      character,
      facing,
      label,
      steps: [{ x, y, time: performance.now() }],
    });
  }

  /** Whether there is a wrench beside every name. */
  showWrench(shown: boolean): void {
    this.wrenchShown = shown;
    for (const { label } of this.players.values()) label.showWrench(shown);
  }

  /** What shows above a player is different now. */
  setTag(id: number, tag: PlayerTag): void {
    const player = this.players.get(id);
    if (!player) return;
    player.tag = tag;
    player.label.showTag(tag);
  }

  /** Call when the world has no owner any more, and with that no co-admins. */
  removeOwner(): void {
    for (const [id, { tag }] of this.players) this.setTag(id, { ...tag, owner: false, coAdmin: false });
  }

  /** Undefined if this player is no longer here. */
  getTag(id: number): PlayerTag | undefined {
    return this.players.get(id)?.tag;
  }

  getName(id: number): string | undefined {
    return this.players.get(id)?.tag.name;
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

  setStatus(id: number, status: PlayerStatus): void {
    this.players.get(id)?.label.showStatus(status);
  }

  /** Shows a player saying something. */
  say(id: number, message: string): void {
    const player = this.players.get(id);
    player?.label.say(message);
    player?.character.talk(message);
  }

  /** Shows a player hitting at a position, in pixels, or without one, placing something. */
  swing(id: number, hitAt?: { x: number; y: number }): void {
    this.players.get(id)?.character.swing(hitAt);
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
      label.follow(character);

      // In pixels per second, from one position to the next
      const time = Math.max(to.time - from.time, 1) / 1000;
      const moving = progress > 0;
      const velocityX = moving ? (to.x - from.x) / time : 0;
      const velocityY = moving ? (to.y - from.y) / time : 0;
      const onGround = Math.abs(velocityY) < GROUND_SPEED;
      character.animate({ facing, velocityX, velocityY, onGround }, delta);
    }
  }

  /** The bodies of everyone, in pixels, where they are drawn. */
  getShownBoxes(): TileArea[] {
    return [...this.players.values()].map(({ character }) => getPlayerBox(fromSpriteCentre(character)));
  }

  /** Where a player is drawn. */
  getSprite(id: number): { x: number; y: number } | undefined {
    return this.players.get(id)?.character;
  }

  getFacing(id: number): 1 | -1 {
    return this.players.get(id)?.facing ?? 1;
  }

  /** Whether anyone is in the way of a block at this tile. */
  isAt(x: number, y: number): boolean {
    return [...this.players.values()].some(({ steps }) =>
      overlapsTile(getPlayerBox(steps[steps.length - 1]), x, y),
    );
  }
}
