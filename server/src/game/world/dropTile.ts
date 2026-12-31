import { TILE_SIZE } from '@/game/config';
import type { TileArea } from '@/game/world/reach';
import type { World } from '@/game/world/World';

/** Ignores overlaps this small (in pixels), such as rounding while touching a wall. */
const TOLERANCE = 0.5;

/**
 * The tile that something a player drops ends up in: right in front of them, or if that is
 * blocked, right behind. Never one they are in, as they would pick it up again at once.
 * Undefined if both are blocked. `body` is in pixels.
 */
export function getDropTile(world: World, body: TileArea, facing: 1 | -1): { x: number; y: number } | undefined {
  const right = Math.floor((body.right - TOLERANCE) / TILE_SIZE) + 1;
  const left = Math.floor((body.left + TOLERANCE) / TILE_SIZE) - 1;
  const y = Math.floor((body.top + body.bottom) / 2 / TILE_SIZE);
  return (facing > 0 ? [right, left] : [left, right])
    .map((x) => ({ x, y }))
    .find((tile) => world.inBounds(tile.x, tile.y) && !world.getBlock(tile.x, tile.y)?.solid);
}
