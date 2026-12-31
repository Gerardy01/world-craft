import Phaser from 'phaser';
import type { Block } from './blocks/Block';
import { ALL_BLOCKS } from './blocks/blocks';
import { getQuarters, getShape, SHAPE_COUNT, SPRITE_CELLS, SPRITE_COLUMNS, SPRITE_ROWS } from './blocks/smartTile';
import { TILE_SIZE } from './config';
import { getEquipment } from './items/items';

export const TILESET_KEY = 'blocks';

/** Stands out, for a block with neither an image nor a color. */
const MISSING_COLOR = { base: '#ff00ff', edge: '#000000' };

/** Cracks in a damaged block. Its frames go from the first to just before it breaks. */
export const CRACKS_KEY = 'blocks/cracks.png';
export const CRACK_COUNT = 5;

/** Loads the cracks and the PNGs named in the block data. Call from a scene's `preload`. */
export function loadBlockImages(scene: Phaser.Scene): void {
  scene.load.spritesheet(CRACKS_KEY, CRACKS_KEY, { frameWidth: TILE_SIZE, frameHeight: TILE_SIZE });
  // Blocks can share an image.
  const paths = new Set(ALL_BLOCKS.map(({ image, smartTile }) => image ?? smartTile));
  // The path doubles as the texture key.
  for (const path of paths) if (path) scene.load.image(path, path);
}

// The tileset is a grid. First come the blocks at the position of their id, then all
// variants of each block that has those: the shapes of a smart block, or the frames of one that opens. Every tile has a border repeating its outermost pixels,
// so that at in-between zoom levels no line of a neighbouring tile shows.
const TILESET_COLUMNS = 16;
export const TILE_MARGIN = 1;
export const TILE_SPACING = 2;

function countVariants({ smartTile, opening }: Block): number {
  return smartTile ? SHAPE_COUNT : (opening?.frames ?? 0);
}

let tileCount = Math.max(...ALL_BLOCKS.map((block) => block.id)) + 1;
/** Where the variants of each block start. */
const firstVariants = new Map<Block, number>();
for (const block of ALL_BLOCKS) {
  firstVariants.set(block, tileCount);
  tileCount += countVariants(block);
}
const TILE_COUNT = tileCount;

/** Position of a block in the tileset. Without a variant, how it looks on its own. */
export function getTileIndex(block: Block, variant?: number): number {
  return variant === undefined ? block.id : firstVariants.get(block)! + variant;
}

/** Every position of a block in the tileset. */
export function getTileIndexes(block: Block): number[] {
  const variants = Array.from({ length: countVariants(block) }, (_, variant) => getTileIndex(block, variant));
  return [getTileIndex(block), ...variants];
}

/** Where a tile is inside the image of the tileset, in pixels. */
export function tilePosition(index: number): { x: number; y: number } {
  const step = TILE_SIZE + TILE_SPACING;
  return {
    x: TILE_MARGIN + (index % TILESET_COLUMNS) * step,
    y: TILE_MARGIN + Math.floor(index / TILESET_COLUMNS) * step,
  };
}

/** Tiles without any see-through pixels. */
const opaqueTiles = new Set<number>();

/** Whether a tile completely hides what is behind it. */
export function isOpaque(tileIndex: number): boolean {
  return opaqueTiles.has(tileIndex);
}

function findOpaqueTiles(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let index = 0; index < TILE_COUNT; index++) {
    const { x: left, y: top } = tilePosition(index);
    let opaque = true;
    for (let y = top; y < top + TILE_SIZE && opaque; y++) {
      for (let x = left; x < left + TILE_SIZE && opaque; x++) {
        opaque = data[(y * width + x) * 4 + 3] === 255;
      }
    }
    if (opaque) opaqueTiles.add(index);
  }
}

/** Creates the image with all blocks, using placeholders where there is no art yet. */
export function createTileset(scene: Phaser.Scene): void {
  const step = TILE_SIZE + TILE_SPACING;
  const rows = Math.ceil(TILE_COUNT / TILESET_COLUMNS);
  const texture = scene.textures.createCanvas(TILESET_KEY, TILESET_COLUMNS * step, rows * step)!;
  const alone = getShape(() => false);

  const add = (index: number, tile: HTMLCanvasElement) => {
    const { x, y } = tilePosition(index);
    // Drawn shifted by a pixel in every direction first, which leaves the border.
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
      texture.context.drawImage(tile, x + dx, y + dy);
    }
    texture.context.clearRect(x, y, TILE_SIZE, TILE_SIZE);
    texture.context.drawImage(tile, x, y);
  };
  for (const block of ALL_BLOCKS) {
    add(getTileIndex(block), drawBlock(scene, block, block.smartTile ? alone : 0));
    for (let variant = 0; variant < countVariants(block); variant++) {
      add(getTileIndex(block, variant), drawBlock(scene, block, variant));
    }
  }
  findOpaqueTiles(texture.context);
  texture.refresh();
}

/** Draws one tile: from its image, or a placeholder if there are none. */
function drawBlock(scene: Phaser.Scene, block: Block, variant: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Undefined if there is no such image, or it failed to load.
  const getImage = (path?: string) =>
    path && scene.textures.exists(path)
      ? (scene.textures.get(path).getSourceImage() as HTMLImageElement)
      : undefined;

  const { image, smartTile, opening } = block;
  const single = getImage(image);
  const sheet = getImage(smartTile);
  if (single) {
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
export function createItemIcon(scene: Phaser.Scene, itemId: number): HTMLCanvasElement {
  const icon = document.createElement('canvas');
  icon.width = TILE_SIZE;
  icon.height = TILE_SIZE;
  const ctx = icon.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const equipment = getEquipment(itemId);
  if (equipment) {
    const image = scene.textures.get(equipment.image).getSourceImage() as HTMLImageElement;
    // What is worn has more in its image than the icon.
    const [w, h] = equipment.slot === 'hand' ? [image.width, image.height] : [TILE_SIZE, TILE_SIZE];
    ctx.drawImage(image, 0, 0, w, h, 0, 0, TILE_SIZE, TILE_SIZE);
  } else {
    const { x, y } = tilePosition(itemId);
    const tileset = scene.textures.get(TILESET_KEY).getSourceImage() as CanvasImageSource;
    ctx.drawImage(tileset, x, y, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
  }
  return icon;
}

/** Texture key for drawing an item in the world. */
export function getItemTexture(scene: Phaser.Scene, itemId: number): string {
  const key = `item-${itemId}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, createItemIcon(scene, itemId));
  return key;
}
