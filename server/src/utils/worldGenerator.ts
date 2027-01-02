import { AIR, BLOCKS } from '@/game/blocks/blocks';
import type { WorldData } from '@/game/protocol';
import { GROUND, SPAWN, WORLD_HEIGHT, WORLD_WIDTH, type GroundLayer } from '@/constants/world';

/** Flat world: the layers of GROUND, with the block to arrive in on top of it in a random column. */
export function generateWorld(): Omit<WorldData, 'name' | 'droppedItems' | 'signs'> {
  const blocks: number[] = new Array(WORLD_WIDTH * WORLD_HEIGHT).fill(AIR);
  const walls: number[] = [...blocks];
  const surface = WORLD_HEIGHT - GROUND.reduce((total, { rows }) => total + rows, 0);

  let index = surface * WORLD_WIDTH;
  for (const layer of GROUND) {
    for (const end = index + layer.rows * WORLD_WIDTH; index < end; index++) {
      blocks[index] = pickBlock(layer);
      if (layer.wall) walls[index] = BLOCKS[layer.wall].id;
    }
  }

  const spawn = { x: Math.floor(Math.random() * WORLD_WIDTH), y: surface - 1 };
  blocks[spawn.y * WORLD_WIDTH + spawn.x] = BLOCKS[SPAWN.block].id;
  blocks[surface * WORLD_WIDTH + spawn.x] = BLOCKS[SPAWN.under].id;
  return { width: WORLD_WIDTH, height: WORLD_HEIGHT, spawn, blocks, walls };
}

function pickBlock({ block, mixedIn = [] }: GroundLayer): number {
  const other = mixedIn.find(({ chance }) => Math.random() < chance);
  return BLOCKS[other?.block ?? block].id;
}
