import type Phaser from 'phaser';
import { TILE_SIZE } from './config';

/** Between the name and the top of the head, in pixels: room for hair and hats. */
const HEAD_ROOM = 11;

/** The name shown above a player. Put it there with `placeNameLabel`. */
export function createNameLabel(scene: Phaser.Scene, name: string): Phaser.GameObjects.Text {
  return scene.add
    .text(0, 0, name, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: 12,
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 3,
      // Stays sharp when zoomed in
      resolution: 3,
    })
    .setOrigin(0.5, 1);
}

/** Keeps the label above a player drawn at `player`. */
export function placeNameLabel(label: Phaser.GameObjects.Text, player: { x: number; y: number }): void {
  label.setPosition(player.x, player.y - TILE_SIZE / 2 - HEAD_ROOM);
}
