import type { Tree } from './blocks/Tree';
import { TILE_SIZE } from './config';

/** What a seed can have on it, in the order of the image. */
const PATTERNS = ['dots', 'cracks', 'zigzag', 'bricks', 'checks', 'grain', 'stripes', 'cross', 'diamond'] as const;
export type SeedPattern = (typeof PATTERNS)[number];

/**
 * The cells of a tree: first its seed, as an item, and then the tree from just planted to done. Some have small pictures
 * of the block that the tree gives, each of `size` and with its middle at one of the `spots`, in pixels. The image of
 * trees has a seed for every pattern, and then the rest, which all trees share.
 */
const CELLS: readonly { size: number; spots: readonly (readonly [x: number, y: number])[] }[] = [
  { size: 0, spots: [] },
  { size: 0, spots: [] },
  { size: 0, spots: [] },
  { size: 0, spots: [] },
  { size: 10, spots: [[9, 13], [23, 13], [16, 7]] },
];
export const TREE_CELLS = CELLS.length;

/** Which cell to show for a tree in the world. The last one is only for when it is done: `progress` is from 0 to 1. */
export function getTreeCell(progress: number): number {
  return 1 + Math.floor(progress * (TREE_CELLS - 2));
}

/** The colors in the image that stand for those of the block, as red, green and blue. */
const BASE = [255, 0, 255];
const EDGE = [128, 0, 128];
/** That of the pattern, which is a lighter shade of the block. */
const MARK = [255, 255, 0];
const MARK_LIGHTNESS = 0.55;

/** Draws a cell. `picture` is the whole tile of the block that the tree gives. */
export function drawTree(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  cell: number,
  { color, pattern }: Tree,
  picture: HTMLCanvasElement,
): void {
  const column = cell === 0 ? PATTERNS.indexOf(pattern) : PATTERNS.length - 1 + cell;
  ctx.drawImage(image, column * TILE_SIZE, 0, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
  if (color) {
    const pixels = ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
    const { data } = pixels;
    const [base, edge] = [color.base, color.edge].map(toRgb);
    const mark = base.map((value) => Math.round(value + (255 - value) * MARK_LIGHTNESS));
    for (let i = 0; i < data.length; i += 4) {
      if (isColor(data, i, BASE)) data.set(base, i);
      else if (isColor(data, i, EDGE)) data.set(edge, i);
      else if (isColor(data, i, MARK)) data.set(mark, i);
    }
    ctx.putImageData(pixels, 0, 0);
  }
  const { size, spots } = CELLS[cell];
  // Smaller than it is: without this, whole rows of pixels would be left out.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (const [x, y] of spots) ctx.drawImage(picture, x - size / 2, y - size / 2, size, size);
  ctx.imageSmoothingEnabled = false;
}

/** From '#rrggbb'. */
function toRgb(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

function isColor(data: Uint8ClampedArray, index: number, color: readonly number[]): boolean {
  return data[index + 3] > 0 && color.every((value, channel) => data[index + channel] === value);
}
