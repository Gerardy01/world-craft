import { Block, type BlockData } from '@/game/blocks/Block';
import { BLOCK_DATA } from '@/game/blocks/blockData';

/** What a block is called in blockData.ts */
export type BlockName = keyof typeof BLOCK_DATA;

/** Id of an empty tile. Not a block. */
export const AIR = 0;

/** Factory: makes one Block per entry of the data, under the same names. */
function createBlocks<Name extends string>(data: Record<Name, BlockData>): Record<Name, Block> {
  const ids = new Set<number>([AIR]);
  const blocks = {} as Record<Name, Block>;
  for (const name in data) {
    const { id } = data[name];
    if (ids.has(id)) throw new Error(`Block "${name}" uses id ${id}, which is already taken`);
    ids.add(id);
    blocks[name] = new Block(data[name]);
  }
  return blocks;
}

/** Every block by its name in blockData.ts, e.g. `BLOCKS.dirt`. */
export const BLOCKS = createBlocks(BLOCK_DATA);

export const ALL_BLOCKS: readonly Block[] = Object.values(BLOCKS);

const blocksById = new Map(ALL_BLOCKS.map((block) => [block.id, block]));

/** Returns the block type for an id, or undefined for air / unknown ids. */
export function getBlock(id: number): Block | undefined {
  return blocksById.get(id);
}
