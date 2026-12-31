import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import { WRENCH_ICON } from './ui/icons';
import './ui/nameLabel.css';

/** How far above the character's tile the name is, in pixels of the world: just clear of hair and hats. */
const HEAD_ROOM = 4;

/**
 * The name shown above a player. It is HTML over the game instead of part of it: that
 * keeps it sharp on every screen, and the same size however far the camera is zoomed.
 */
export class NameLabel {
  private readonly scene: Phaser.Scene;
  private readonly element = document.createElement('div');
  private readonly name: string;
  /** Where the bottom centre of the name is, in the world. */
  private x = 0;
  private y = 0;

  /** With `onWrench` there can be a wrench beside the name, see `showWrench`. */
  constructor(scene: Phaser.Scene, name: string, player: { x: number; y: number }, onWrench?: () => void) {
    this.scene = scene;
    this.name = name;
    this.element.className = 'name-label';
    this.element.textContent = name;
    if (onWrench) this.element.append(createWrench(name, onWrench));
    this.follow(player);
    // Behind the buttons and menus, which come later in the page.
    scene.game.canvas.after(this.element);
    // Only once drawn is it known what the camera shows.
    scene.events.on(Phaser.Scenes.Events.RENDER, this.draw, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Keeps the name above a player drawn at `player`. */
  follow(player: { x: number; y: number }): void {
    this.x = player.x;
    this.y = player.y - TILE_SIZE / 2 - HEAD_ROOM;
  }

  /** Turns green if this is the player who locked the world. `owner` is their name, if anyone did. */
  showOwner(owner: string | null): void {
    this.element.classList.toggle('world-owner', this.name === owner);
  }

  showWrench(shown: boolean): void {
    this.element.classList.toggle('with-wrench', shown);
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.RENDER, this.draw, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.element.remove();
  }

  private draw(): void {
    const { worldView, zoom } = this.scene.cameras.main;
    const left = (this.x - worldView.x) * zoom;
    const top = (this.y - worldView.y) * zoom;
    this.element.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
  }
}

function createWrench(name: string, onPress: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'name-wrench';
  button.ariaLabel = `Wrench ${name}`;
  button.innerHTML = `<svg viewBox="0 0 24 24">${WRENCH_ICON}</svg>`;
  button.addEventListener('click', () => {
    // Otherwise the button keeps focus and Space (jump) would press it again.
    button.blur();
    onPress();
  });
  return button;
}
