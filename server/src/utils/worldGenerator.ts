import { AIR, BLOCKS } from '@/game/blocks/blocks';
import type { WorldData } from '@/game/protocol';
import {
  BEDROCK_LAYERS,
  DIRT_LAYERS,
  LAVA_CHANCE,
  LAVA_LAYERS,
  ROCK_CHANCE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '@/constants/world';

/**
 * Flat world: bedrock at the bottom, dirt on top of it, air above. Rocks are spread through the
 * dirt below the surface, and its lowest layers are mostly lava. All of that has soil wall behind
 * it. The main door stands on the surface in a random column, with bedrock under it so that the
 * ground there can't be dug away.
 */
export function generateWorld(): Omit<WorldData, 'name' | 'droppedItems'> {
  const blocks: number[] = new Array(WORLD_WIDTH * WORLD_HEIGHT).fill(AIR);
  const walls: number[] = [...blocks];
  const bedrockTop = WORLD_HEIGHT - BEDROCK_LAYERS;
  const dirtTop = bedrockTop - DIRT_LAYERS;

  for (let y = dirtTop; y < WORLD_HEIGHT; y++) {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      let block = BLOCKS.dirt.id;
      if (y >= bedrockTop) block = BLOCKS.bedrock.id;
      else if (y >= bedrockTop - LAVA_LAYERS && Math.random() < LAVA_CHANCE) block = BLOCKS.lava.id;
      else if (y > dirtTop && Math.random() < ROCK_CHANCE) block = BLOCKS.rock.id;
      blocks[y * WORLD_WIDTH + x] = block;
      if (y < bedrockTop) walls[y * WORLD_WIDTH + x] = BLOCKS.soilWall.id;
    }
  }

  const spawn = { x: Math.floor(Math.random() * WORLD_WIDTH), y: dirtTop - 1 };
  blocks[spawn.y * WORLD_WIDTH + spawn.x] = BLOCKS.mainDoor.id;
  blocks[(spawn.y + 1) * WORLD_WIDTH + spawn.x] = BLOCKS.bedrock.id;
  return { width: WORLD_WIDTH, height: WORLD_HEIGHT, spawn, blocks, walls };
}
