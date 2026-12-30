import { PLAYER_HITBOX_HEIGHT, PLAYER_HITBOX_WIDTH, TILE_SIZE } from '@/game/config';
import type { TileArea } from '@/game/world/reach';

/** The collision box of a player, in pixels, from the position of its top left. */
export function getPlayerBox({ x, y }: { x: number; y: number }): TileArea {
  return { left: x, top: y, right: x + PLAYER_HITBOX_WIDTH, bottom: y + PLAYER_HITBOX_HEIGHT };
}

/** Position (top left of the collision box) of a player standing in a tile, like the main door. */
export function standingIn(tile: { x: number; y: number }): { x: number; y: number } {
  return {
    x: (tile.x + 0.5) * TILE_SIZE - PLAYER_HITBOX_WIDTH / 2,
    y: (tile.y + 1) * TILE_SIZE - PLAYER_HITBOX_HEIGHT,
  };
}
