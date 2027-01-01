import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { PlayerStatus, PlayerTag } from './net/protocol';
import './ui/nameLabel.css';
import { showPlayerTag } from './ui/playerName';
import { createWrenchButton } from './ui/wrenchButton';

/** How far above the character's tile the name is, in pixels of the world: just clear of hair and hats. */
const HEAD_ROOM = 4;
/** A name that is higher than normal comes down to keep this much room above its bottom on the screen, in px. */
const MIN_TOP = 20;
/** The most speech bubbles above a player at once. */
const MAX_BUBBLES = 4;
/** How long a speech bubble shows, in ms: always this long, and more for every letter. */
const BUBBLE_TIME = 3000;
const BUBBLE_TIME_PER_LETTER = 50;
/** Room left between a bubble and the sides of the screen, in px. */
const BUBBLE_MARGIN = 6;
const STATUS_TEXTS = { typing: '...', away: 'brb' };

interface Bubble {
  element: HTMLElement;
  width: number;
  /** As in `performance.now`. */
  endsAt: number;
  timer: number;
}

/**
 * The name shown above a player. It is HTML over the game instead of part of it: that
 * keeps it sharp on every screen, and the same size however far the camera is zoomed.
 */
export class NameLabel {
  private readonly scene: Phaser.Scene;
  private readonly element = document.createElement('div');
  private readonly text = document.createElement('span');
  private readonly wrench?: HTMLElement;
  /** Holds the bubbles, oldest at the top. */
  private readonly speech = document.createElement('div');
  private readonly status = document.createElement('div');
  /** Oldest first. */
  private readonly bubbles: Bubble[] = [];
  /** Where the bottom centre of the name is, in the world. */
  private x = 0;
  private y = 0;
  /** How much higher than normal that is. */
  private rise = 0;

  /** With `onWrench` there can be a wrench beside the name, see `showWrench`. */
  constructor(scene: Phaser.Scene, tag: PlayerTag, player: { x: number; y: number }, onWrench?: () => void) {
    this.scene = scene;
    this.element.className = 'name-label';
    this.speech.className = 'speech';
    this.status.className = 'player-status';
    this.status.hidden = true;
    this.element.append(this.text, this.speech, this.status);
    if (onWrench) {
      this.wrench = createWrenchButton(tag.name, onWrench);
      this.element.append(this.wrench);
    }
    this.showTag(tag);
    this.follow(player);
    // Behind the buttons and menus, which come later in the page.
    scene.game.canvas.after(this.element);
    // Only once drawn is it known what the camera shows.
    scene.events.on(Phaser.Scenes.Events.RENDER, this.draw, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Keeps the name above a player drawn at `player`, and `rise` pixels of the world higher than normal. */
  follow(player: { x: number; y: number }, rise = 0): void {
    this.x = player.x;
    this.y = player.y - TILE_SIZE / 2 - HEAD_ROOM - rise;
    this.rise = rise;
  }

  /** The name, with what it shows about the player. */
  showTag(tag: PlayerTag): void {
    this.text.textContent = tag.name;
    if (this.wrench) this.wrench.ariaLabel = `Wrench ${tag.name}`;
    showPlayerTag(this.element, tag);
  }

  /** Shows what the player says in a bubble, for long enough to read it. Goes below what they said just before. */
  say(message: string): void {
    const element = document.createElement('div');
    element.className = 'speech-bubble';
    element.textContent = message;
    this.speech.append(element);
    // In front of the names and bubbles of the others
    const labels = document.querySelectorAll('.name-label');
    const last = labels[labels.length - 1];
    if (last !== this.element) last.after(this.element);

    const now = performance.now();
    const time = BUBBLE_TIME + message.length * BUBBLE_TIME_PER_LETTER;
    // Not before the one above it
    const endsAt = Math.max(now + time, this.bubbles.at(-1)?.endsAt ?? 0);
    const bubble: Bubble = { element, width: element.offsetWidth, endsAt, timer: 0 };
    bubble.timer = window.setTimeout(() => {
      // With any above it that end at the same time: timers may be a little out of order.
      while (this.bubbles.includes(bubble)) this.removeOldestBubble();
    }, endsAt - now);
    this.bubbles.push(bubble);
    if (this.bubbles.length > MAX_BUBBLES) this.removeOldestBubble();
  }

  private removeOldestBubble(): void {
    const bubble = this.bubbles.shift();
    clearTimeout(bubble?.timer);
    bubble?.element.remove();
  }

  /** Beside the player: what keeps them from playing, if anything. */
  showStatus(status: PlayerStatus): void {
    this.status.hidden = !status;
    this.status.textContent = status ? STATUS_TEXTS[status] : '';
  }

  showWrench(shown: boolean): void {
    this.element.classList.toggle('with-wrench', shown);
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.RENDER, this.draw, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    while (this.bubbles.length > 0) this.removeOldestBubble();
    this.element.remove();
  }

  private draw(): void {
    const { worldView, zoom } = this.scene.cameras.main;
    const left = (this.x - worldView.x) * zoom;
    const raisedTop = (this.y - worldView.y) * zoom;
    const normalTop = raisedTop + this.rise * zoom;
    const top = Math.max(raisedTop, Math.min(normalTop, MIN_TOP));
    // For what has to be somewhere on the character, see nameLabel.css
    this.element.style.setProperty('--zoom', String(zoom));
    this.element.style.setProperty('--rise', String((normalTop - top) / zoom));
    this.element.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
    // On the screen, as long as the player is
    if (left < 0 || left > window.innerWidth) return;
    for (const { element, width } of this.bubbles) {
      const room = width / 2 + BUBBLE_MARGIN;
      const shift = Math.max(Math.min(left, window.innerWidth - room), room) - left;
      element.style.setProperty('--shift', `${shift}px`);
    }
  }
}
