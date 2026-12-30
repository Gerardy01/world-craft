import Phaser from 'phaser';
import type { Block } from './blocks/Block';
import { ALL_BLOCKS } from './blocks/blocks';
import { getQuarters, getShape, SHAPE_COUNT } from './blocks/smartTile';
import { TILE_SIZE } from './config';

export const TILESET_KEY = 'blocks';
export const PLAYER_KEY = 'player';

/** Stands out, for a block with neither an image nor a color. */
const MISSING_COLOR = { base: '#ff00ff', edge: '#000000' };

/** Cracks in a damaged block, from the first to just before it breaks. */
export const CRACK_KEYS = [1, 2, 3, 4, 5].map((stage) => `blocks/cracks/${stage}.png`);

/** Loads the cracks and the PNGs named in the block data. Call from a scene's `preload`. */
export function loadBlockImages(scene: Phaser.Scene): void {
  for (const path of CRACK_KEYS) scene.load.image(path, path);
  for (const { image, smartTile } of ALL_BLOCKS) {
    // The path doubles as the texture key.
    for (const path of [image, ...Object.values(smartTile ?? {})]) {
      if (path) scene.load.image(path, path);
    }
  }
}

/** Creates everything the game draws with, using placeholders where there is no art yet. */
export function createTextures(scene: Phaser.Scene): void {
  createTileset(scene);
  createPlayer(scene);
}

// The tileset is a grid. First come the blocks at the position of their id, then all
// shapes of each smart block. Every tile has a border repeating its outermost pixels,
// so that at in-between zoom levels no line of a neighbouring tile shows.
const TILESET_COLUMNS = 16;
export const TILE_MARGIN = 1;
export const TILE_SPACING = 2;

const SMART_BLOCKS = ALL_BLOCKS.filter((block) => block.smartTile);
const FIRST_SHAPE_INDEX = Math.max(...ALL_BLOCKS.map((block) => block.id)) + 1;
const TILE_COUNT = FIRST_SHAPE_INDEX + SMART_BLOCKS.length * SHAPE_COUNT;

/** Position of a block in the tileset. Without a shape, how it looks on its own. */
export function getTileIndex(block: Block, shape?: number): number {
  if (shape === undefined) return block.id;
  return FIRST_SHAPE_INDEX + SMART_BLOCKS.indexOf(block) * SHAPE_COUNT + shape;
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

function createTileset(scene: Phaser.Scene): void {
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
    add(getTileIndex(block), drawBlock(scene, block, alone));
    if (!block.smartTile) continue;
    for (let shape = 0; shape < SHAPE_COUNT; shape++) {
      add(getTileIndex(block, shape), drawBlock(scene, block, shape));
    }
  }
  findOpaqueTiles(texture.context);
  texture.refresh();
}

/** Draws one tile: from its image(s), or a placeholder if there are none. */
function drawBlock(scene: Phaser.Scene, block: Block, shape: number): HTMLCanvasElement {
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

  const { image, smartTile } = block;
  const single = getImage(image);
  if (single) {
    ctx.drawImage(single, 0, 0, TILE_SIZE, TILE_SIZE);
  } else if (smartTile && getImage(smartTile.middle)) {
    const half = TILE_SIZE / 2;
    for (const { right, bottom, sprites } of getQuarters(shape)) {
      const source = sprites.map((name) => getImage(smartTile[name])).find((found) => found)!;
      const [w, h] = [source.width / 2, source.height / 2];
      ctx.drawImage(source, right * w, bottom * h, w, h, right * half, bottom * half, half, half);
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

/** A picture of a block for use in the HTML interface. */
export function createBlockIcon(scene: Phaser.Scene, blockId: number): HTMLCanvasElement {
  const icon = document.createElement('canvas');
  icon.width = TILE_SIZE;
  icon.height = TILE_SIZE;
  const { x, y } = tilePosition(blockId);
  const tileset = scene.textures.get(TILESET_KEY).getSourceImage() as CanvasImageSource;
  icon
    .getContext('2d')!
    .drawImage(tileset, x, y, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
  return icon;
}

/** Texture key for drawing an item in the world. Items are blocks for now. */
export function getItemTexture(scene: Phaser.Scene, itemId: number): string {
  const key = `item-${itemId}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, createBlockIcon(scene, itemId));
  return key;
}

function createPlayer(scene: Phaser.Scene): void {
  const texture = scene.textures.createCanvas(PLAYER_KEY, TILE_SIZE, TILE_SIZE)!;
  const ctx = texture.context;
  ctx.fillStyle = '#e8473f';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  // Eyes sit on the right: the sprite faces right by default.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(14, 8, 6, 8);
  ctx.fillRect(24, 8, 6, 8);
  ctx.fillStyle = '#000000';
  ctx.fillRect(17, 11, 3, 4);
  ctx.fillRect(27, 11, 3, 4);
  texture.refresh();
}
