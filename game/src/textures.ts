import Phaser from 'phaser';
import type { Block } from './blocks/Block';
import { ALL_BLOCKS } from './blocks/blocks';
import { SHAPE_COUNT } from './blocks/smartTile';
import { Tree } from './blocks/Tree';
import { TILE_SIZE } from './config';
import { TREE_CELLS } from './treePicture';
import { ALONE, drawBlock, drawItemIcon, type GetImage } from './itemIcon';

export const TILESET_KEY = 'blocks';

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

// The tileset is a grid. First come the blocks, after one cell that stays empty, then all
// variants of each block that has those: the shapes of a smart block, the frames of one that opens, or the cells of a tree. Every tile has a border repeating its outermost pixels,
// so that at in-between zoom levels no line of a neighbouring tile shows.
const TILESET_COLUMNS = 16;
export const TILE_MARGIN = 1;
export const TILE_SPACING = 2;

function countVariants(block: Block): number {
  const { smartTile, opening } = block;
  if (block instanceof Tree) return TREE_CELLS;
  return smartTile ? SHAPE_COUNT : (opening?.frames ?? 0);
}

const positions = new Map(ALL_BLOCKS.map((block, index) => [block, index + 1]));
let tileCount = ALL_BLOCKS.length + 1;
/** Where the variants of each block start. */
const firstVariants = new Map<Block, number>();
for (const block of ALL_BLOCKS) {
  firstVariants.set(block, tileCount);
  tileCount += countVariants(block);
}
const TILE_COUNT = tileCount;

/** Position of a block in the tileset. Without a variant, how it looks on its own. */
export function getTileIndex(block: Block, variant?: number): number {
  return variant === undefined ? positions.get(block)! : firstVariants.get(block)! + variant;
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
  const getImage = imagesOf(scene);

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
    add(getTileIndex(block), drawBlock(getImage, block, block.smartTile ? ALONE : 0));
    for (let variant = 0; variant < countVariants(block); variant++) {
      add(getTileIndex(block, variant), drawBlock(getImage, block, variant));
    }
  }
  findOpaqueTiles(texture.context);
  texture.refresh();
}

/** The images that the game loaded. */
function imagesOf(scene: Phaser.Scene): GetImage {
  return (path) =>
    // Not there if it failed to load
    scene.textures.exists(path) ? (scene.textures.get(path).getSourceImage() as HTMLImageElement) : undefined;
}

/** A picture of an item for use in the HTML interface. */
export function createItemIcon(scene: Phaser.Scene, itemId: number): HTMLCanvasElement {
  return drawItemIcon(imagesOf(scene), itemId);
}

/** Texture key for drawing an item in the world. */
export function getItemTexture(scene: Phaser.Scene, itemId: number): string {
  const key = `item-${itemId}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, createItemIcon(scene, itemId));
  return key;
}
