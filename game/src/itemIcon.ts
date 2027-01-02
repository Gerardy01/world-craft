import type { Block } from './blocks/Block';
import { getBlock } from './blocks/blocks';
import { getQuarters, getShape, SPRITE_CELLS, SPRITE_COLUMNS, SPRITE_ROWS } from './blocks/smartTile';
import { Tree } from './blocks/Tree';
import { TILE_SIZE } from './config';
import { getEquipment } from './items/items';
import { drawTree } from './treePicture';

// Without Phaser, so that the menus can show items while the game isn't loaded.

/** Gets an image in the `public` folder by its path. Undefined if it isn't there. */
export type GetImage = (path: string) => HTMLImageElement | undefined;

/** Stands out, for a block with neither an image nor a color. */
const MISSING_COLOR = { base: '#ff00ff', edge: '#000000' };
/** The shape of a smart block without neighbours. */
export const ALONE = getShape(() => false);

function createCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  return canvas;
}

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** Draws one tile: from its image, or a placeholder if there are none. */
export function drawBlock(getImage: GetImage, block: Block, variant: number, canvas = createCanvas()): HTMLCanvasElement {
  const ctx = getContext(canvas);
  const { image, smartTile, opening } = block;
  const single = image && getImage(image);
  const sheet = smartTile && getImage(smartTile);
  if (single && block instanceof Tree) {
    const { fruit } = block;
    drawTree(ctx, single, variant, block, drawBlock(getImage, fruit, fruit.smartTile ? ALONE : 0));
  } else if (single) {
    const w = single.width / (opening?.frames ?? 1);
    ctx.drawImage(single, variant * w, 0, w, single.height, 0, 0, TILE_SIZE, TILE_SIZE);
  } else if (sheet) {
    const half = TILE_SIZE / 2;
    // Half a sprite. Those may have more pixels than a tile.
    const [w, h] = [sheet.width / SPRITE_COLUMNS / 2, sheet.height / SPRITE_ROWS / 2];
    for (const { right, bottom, sprite } of getQuarters(variant)) {
      const [column, row] = SPRITE_CELLS[sprite];
      const [x, y] = [(column * 2 + right) * w, (row * 2 + bottom) * h];
      ctx.drawImage(sheet, x, y, w, h, right * half, bottom * half, half, half);
    }
  } else {
    drawPlaceholder(ctx, block);
  }
  return canvas;
}

function drawPlaceholder(ctx: CanvasRenderingContext2D, block: Block): void {
  const { base, edge } = block.color ?? MISSING_COLOR;
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  ctx.fillStyle = base;
  ctx.fillRect(1, 1, TILE_SIZE - 2, TILE_SIZE - 2);
}

/** A picture of an item for use in the HTML interface. */
export function drawItemIcon(getImage: GetImage, itemId: number, canvas = createCanvas()): HTMLCanvasElement {
  const equipment = getEquipment(itemId);
  const block = getBlock(itemId);
  if (block) return drawBlock(getImage, block, block.smartTile ? ALONE : 0, canvas);
  const image = equipment && getImage(equipment.image);
  if (!image) return canvas;
  // What is worn has more in its image than the icon.
  const [w, h] = equipment.slot === 'hand' ? [image.width, image.height] : [TILE_SIZE, TILE_SIZE];
  getContext(canvas).drawImage(image, 0, 0, w, h, 0, 0, TILE_SIZE, TILE_SIZE);
  return canvas;
}

/** Same, but loads the image itself: it is empty until that is done. */
export function loadItemIcon(itemId: number): HTMLCanvasElement {
  const canvas = createCanvas();
  const block = getBlock(itemId);
  const fruit = block instanceof Tree ? block.fruit : undefined;
  const paths = [getEquipment(itemId)?.image, ...[block, fruit].map((other) => other?.image ?? other?.smartTile)];
  void Promise.all(paths.filter((path) => path !== undefined).map(loadImage)).then((loaded) => {
    const images = new Map(loaded);
    drawItemIcon((path) => images.get(path), itemId, canvas);
  });
  return canvas;
}

/** With its path. The image is undefined if it failed to load. */
function loadImage(path: string): Promise<[string, HTMLImageElement | undefined]> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve([path, image]);
    image.onerror = () => resolve([path, undefined]);
    image.src = path;
  });
}
