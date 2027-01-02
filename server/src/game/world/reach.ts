import { REACH, TILE_SIZE } from '@/game/config';

/** A rectangle of tiles; all bounds are inclusive. */
export interface TileArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Ignores overlaps this small (in pixels), such as rounding while touching a wall. */
const TOLERANCE = 0.5;

/**
 * The tiles a player can hit or place blocks on: every tile their body is on, plus REACH around
 * those. So it is 5x5 when lined up with a tile, and wider when across two.
 * `body` is in pixels.
 */
export function getReach(body: TileArea): TileArea {
  const toTile = (px: number) => Math.floor(px / TILE_SIZE);
  return {
    left: toTile(body.left + TOLERANCE) - REACH,
    right: toTile(body.right - TOLERANCE) + REACH,
    top: toTile(body.top + TOLERANCE) - REACH,
    bottom: toTile(body.bottom - TOLERANCE) + REACH,
  };
}

/** Whether a body (in pixels) is in the way of a block at this tile. */
export function overlapsTile(body: TileArea, x: number, y: number): boolean {
  return (
    body.right - TOLERANCE > x * TILE_SIZE &&
    body.left + TOLERANCE < (x + 1) * TILE_SIZE &&
    body.bottom - TOLERANCE > y * TILE_SIZE &&
    body.top + TOLERANCE < (y + 1) * TILE_SIZE
  );
}

export function isInArea(area: TileArea, x: number, y: number): boolean {
  return x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;
}

/** Whether something square of this `size`, with its centre at a point, is at least partly in an area. All in pixels. */
export function overlapsArea(area: TileArea, { x, y }: { x: number; y: number }, size: number): boolean {
  const half = size / 2;
  return x + half > area.left && x - half < area.right && y + half > area.top && y - half < area.bottom;
}
