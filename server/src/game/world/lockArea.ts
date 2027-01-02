import type { World } from '@/game/world/World';

// Which tiles a lock can cover. Only the server needs to know: it tells the game.
// Tiles are given by their index, as in WorldData. `isFree` is for leaving out what another lock covers.

/** The tiles from a lock up to the edges of a square around it. That moves to stay inside of the world. */
export function getSquare(
  world: World,
  lock: { x: number; y: number },
  size: number,
  isFree: (tile: number) => boolean
): number[] {
  const left = keepInside(lock.x - Math.floor((size - 1) / 2), size, world.width);
  const top = keepInside(lock.y - Math.floor(size / 2), size, world.height);
  const tiles: number[] = [];
  for (let y = top; y < top + size; y++) {
    for (let x = left; x < left + size; x++) {
      const tile = y * world.width + x;
      if (world.inBounds(x, y) && isFree(tile)) tiles.push(tile);
    }
  }
  return tiles;
}

/**
 * The tiles with a block or wall that are connected to a lock, nearest first, up to `max` with the lock itself.
 * Not what can't be broken, as there is nothing to protect.
 */
export function getConnected(
  world: World,
  lock: { x: number; y: number },
  max: number,
  isFree: (tile: number) => boolean
): number[] {
  const tiles = new Set([lock.y * world.width + lock.x]);
  // Also goes over those added on the way
  for (const tile of tiles) {
    const x = tile % world.width;
    const y = Math.floor(tile / world.width);
    for (const [nextX, nextY] of [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]]) {
      if (tiles.size >= max) return [...tiles];
      const next = nextY * world.width + nextX;
      if (world.getHitTarget(nextX, nextY)?.breakable && isFree(next)) tiles.add(next);
    }
  }
  return [...tiles];
}

function keepInside(start: number, size: number, end: number): number {
  return Math.max(Math.min(start, end - size), 0);
}
