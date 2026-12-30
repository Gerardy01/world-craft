/**
 * Smart tiles: a block picks its look from which of its 8 neighbours it connects to,
 * like rule tiles in Unity. This file only decides which sprites to use where;
 * textures.ts does the drawing.
 */

/** The sprite (a PNG in the `public` folder) for each position. Only `middle` is needed. */
export interface SmartTileSprites {
  middle: string;
  top?: string;
  bottom?: string;
  left?: string;
  right?: string;
  topLeft?: string;
  topRight?: string;
  bottomLeft?: string;
  bottomRight?: string;
  /**
   * For blocks with neighbours on two sides, but not diagonally between them. One
   * image for all four: each corner of it is used for that corner of the block.
   */
  innerCorners?: string;
}

export type SpriteName = keyof SmartTileSprites;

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

export interface QuarterSprites {
  /** Which quarter: 0 or 1 for left/right and for top/bottom. */
  right: 0 | 1;
  bottom: 0 | 1;
  /** Sprites to take this quarter from, best first, as most are optional. */
  sprites: SpriteName[];
}

/** How to put a shape together from the sprites. */
export function getQuarters(shape: number): QuarterSprites[] {
  const mask = SHAPES[shape];
  const whole = WHOLE_SPRITES.get(mask);

  return QUARTERS.map(({ right, bottom, v, h, diagonal, vName, hName, corner }) => {
    let sprites: SpriteName[];
    if (!(mask & v) && !(mask & h)) sprites = [corner, vName, hName];
    else if (!(mask & v)) sprites = [vName];
    else if (!(mask & h)) sprites = [hName];
    else if (!(mask & diagonal)) sprites = ['innerCorners'];
    else sprites = [];
    return { right, bottom, sprites: [...(whole ? [whole] : []), ...sprites, 'middle'] };
  });
}
