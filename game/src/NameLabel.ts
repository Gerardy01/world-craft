import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { PlayerTag } from './net/protocol';
import './ui/nameLabel.css';
import { createWrenchButton } from './ui/wrenchButton';

/** How far above the character's tile the name is, in pixels of the world: just clear of hair and hats. */
const HEAD_ROOM = 4;

/**
 * The name shown above a player. It is HTML over the game instead of part of it: that
 * keeps it sharp on every screen, and the same size however far the camera is zoomed.
 */
export class NameLabel {
  private readonly scene: Phaser.Scene;
  private readonly element = document.createElement('div');
  private readonly text = document.createElement('span');
  private readonly wrench?: HTMLElement;
  /** Where the bottom centre of the name is, in the world. */
  private x = 0;
  private y = 0;

  /** With `onWrench` there can be a wrench beside the name, see `showWrench`. */
  constructor(scene: Phaser.Scene, tag: PlayerTag, player: { x: number; y: number }, onWrench?: () => void) {
    this.scene = scene;
    this.element.className = 'name-label';
    this.element.append(this.text);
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

  /** Keeps the name above a player drawn at `player`. */
  follow(player: { x: number; y: number }): void {
    this.x = player.x;
    this.y = player.y - TILE_SIZE / 2 - HEAD_ROOM;
  }

  /**
   * The name, in the color of the player's role and then with an @ in front. Without one it is green for who locked
   * the world, and light green for co-admins.
   */
  showTag({ name, roleColor, owner, coAdmin }: PlayerTag): void {
    this.text.textContent = name;
    if (this.wrench) this.wrench.ariaLabel = `Wrench ${name}`;
    const { classList, style } = this.element;
    classList.toggle('with-role', roleColor !== null);
    classList.toggle('dark', roleColor !== null && isDark(roleColor));
    style.color = roleColor ?? '';
    classList.toggle('world-owner', owner);
    classList.toggle('co-admin', coAdmin);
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

/** Whether a color like '#4b0082' needs something light around it. */
function isDark(color: string): boolean {
  const { red, green, blue } = Phaser.Display.Color.HexStringToColor(color);
  return 0.299 * red + 0.587 * green + 0.114 * blue < 110;
}
