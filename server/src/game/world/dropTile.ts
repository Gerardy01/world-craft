import { TILE_SIZE } from '@/game/config';
import type { TileArea } from '@/game/world/reach';
import type { World } from '@/game/world/World';

/**
 * The tile that something a player drops ends up in: right in front of the one that the middle of
 * their body is in. Undefined if that is blocked. `body` is in pixels, and may already be a bit in that tile.
 */
export function getDropTile(world: World, body: TileArea, facing: 1 | -1): { x: number; y: number } | undefined {
  const x = Math.floor((body.left + body.right) / 2 / TILE_SIZE) + facing;
  const y = Math.floor((body.top + body.bottom) / 2 / TILE_SIZE);
  return world.inBounds(x, y) && !world.getBlock(x, y)?.solid ? { x, y } : undefined;
}
