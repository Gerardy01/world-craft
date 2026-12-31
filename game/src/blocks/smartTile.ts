/**
 * Smart tiles: a block picks its look from which of its 8 neighbours it connects to,
 * like rule tiles in Unity. This file only decides which sprites to use where;
 * textures.ts does the drawing.
 */

/**
 * Where each sprite is in the PNG of a smart tile, as column and row. That has 4x3 cells: the block
 * as a whole on the left, and one more in the top right. The other two are not used.
 */
export const SPRITE_CELLS = {
  topLeft: [0, 0],
  top: [1, 0],
  topRight: [2, 0],
  left: [0, 1],
  middle: [1, 1],
  right: [2, 1],
  bottomLeft: [0, 2],
  bottom: [1, 2],
  bottomRight: [2, 2],
  /**
   * For blocks with neighbours on two sides, but not diagonally between them. One
   * sprite for all four: each corner of it is used for that corner of the block.
   */
  innerCorners: [3, 0],
} as const;
export const SPRITE_COLUMNS = 4;
export const SPRITE_ROWS = 3;

export type SpriteName = keyof typeof SPRITE_CELLS;

// One bit per neighbour the block connects to.
const TOP = 1;
const RIGHT = 2;
const BOTTOM = 4;
const LEFT = 8;
const TOP_LEFT = 16;
const TOP_RIGHT = 32;
const BOTTOM_RIGHT = 64;
const BOTTOM_LEFT = 128;
const ALL = 255;

/**
 * The four quarters of a tile. The two sides and the diagonal that a quarter borders
 * fully decide how it looks.
 */
const QUARTERS = [
  { right: 0, bottom: 0, v: TOP, h: LEFT, diagonal: TOP_LEFT, vName: 'top', hName: 'left', corner: 'topLeft' },
  { right: 1, bottom: 0, v: TOP, h: RIGHT, diagonal: TOP_RIGHT, vName: 'top', hName: 'right', corner: 'topRight' },
  { right: 0, bottom: 1, v: BOTTOM, h: LEFT, diagonal: BOTTOM_LEFT, vName: 'bottom', hName: 'left', corner: 'bottomLeft' },
  { right: 1, bottom: 1, v: BOTTOM, h: RIGHT, diagonal: BOTTOM_RIGHT, vName: 'bottom', hName: 'right', corner: 'bottomRight' },
] as const;

/** Drops diagonals that make no difference: those without both sides next to them. */
function simplify(mask: number): number {
  for (const { v, h, diagonal } of QUARTERS) {
    if (!(mask & v && mask & h)) mask &= ~diagonal;
  }
  return mask;
}

/** Every distinct shape, 47 in total. A shape's position in this list is its number. */
const SHAPES = [...new Set(Array.from({ length: ALL + 1 }, (_, mask) => simplify(mask)))];

export const SHAPE_COUNT = SHAPES.length;

/** Shape number of a block, given whether it connects to the neighbour at an offset. */
export function getShape(connects: (dx: number, dy: number) => boolean): number {
  let mask = 0;
  if (connects(0, -1)) mask |= TOP;
  if (connects(1, 0)) mask |= RIGHT;
  if (connects(0, 1)) mask |= BOTTOM;
  if (connects(-1, 0)) mask |= LEFT;
  if (connects(-1, -1)) mask |= TOP_LEFT;
  if (connects(1, -1)) mask |= TOP_RIGHT;
  if (connects(1, 1)) mask |= BOTTOM_RIGHT;
  if (connects(-1, 1)) mask |= BOTTOM_LEFT;
  return SHAPES.indexOf(simplify(mask));
}

/** Shapes that are exactly one sprite, which is then used whole. */
const WHOLE_SPRITES = new Map<number, SpriteName>([
  [ALL, 'middle'],
  [simplify(ALL & ~TOP), 'top'],
  [simplify(ALL & ~BOTTOM), 'bottom'],
  [simplify(ALL & ~LEFT), 'left'],
  [simplify(ALL & ~RIGHT), 'right'],
  [simplify(ALL & ~TOP & ~LEFT), 'topLeft'],
  [simplify(ALL & ~TOP & ~RIGHT), 'topRight'],
  [simplify(ALL & ~BOTTOM & ~LEFT), 'bottomLeft'],
  [simplify(ALL & ~BOTTOM & ~RIGHT), 'bottomRight'],
]);

export interface QuarterSprite {
  /** Which quarter: 0 or 1 for left/right and for top/bottom. */
  right: 0 | 1;
  bottom: 0 | 1;
  /** The sprite to take this quarter from. */
  sprite: SpriteName;
}

/** How to put a shape together from the sprites. */
export function getQuarters(shape: number): QuarterSprite[] {
  const mask = SHAPES[shape];
  const whole = WHOLE_SPRITES.get(mask);

  return QUARTERS.map(({ right, bottom, v, h, diagonal, vName, hName, corner }) => {
    let sprite: SpriteName = 'middle';
    if (whole) sprite = whole;
    else if (!(mask & v) && !(mask & h)) sprite = corner;
    else if (!(mask & v)) sprite = vName;
    else if (!(mask & h)) sprite = hName;
    else if (!(mask & diagonal)) sprite = 'innerCorners';
    return { right, bottom, sprite };
  });
}
