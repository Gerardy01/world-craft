import type { BlockData } from '@/game/blocks/Block';

/**
 * The rules of every block. How blocks look and what touching them does is up to the game,
 * in game/src/blocks/blockData.ts. A new block, or other hit points, go in both.
 *
 * Ids are in saved worlds: never reuse or renumber them. 0 is taken by air.
 */
export const BLOCK_DATA = {
  dirt: { id: 1, name: 'dirt', hitPoints: 4 },
  bedrock: { id: 2, name: 'bedrock', hitPoints: null },
  /** The entrance to the world: players spawn in it, so it can't be solid or broken */
  mainDoor: { id: 3, name: 'main door', hitPoints: null, solid: false },
  rock: { id: 4, name: 'rock', hitPoints: 7 },
  lava: { id: 5, name: 'lava', hitPoints: 4 },
  soilWall: { id: 6, name: 'soil wall', hitPoints: 4, layer: 'wall' },
  /** Back to its owner when it breaks, so that nobody else can take it */
  worldLock: {
    id: 7,
    name: 'world lock',
    hitPoints: 15,
    behaviors: [{ type: 'worldLock' }],
    drop: { mode: 'inventory' },
  },
  entrance: { id: 8, name: 'entrance', hitPoints: 6, solid: false, lock: { locked: false, otherId: 9 } },
  lockedEntrance: {
    id: 9,
    name: 'entrance',
    hitPoints: 6,
    solid: false,
    membersOnly: true,
    lock: { locked: true, otherId: 8 },
    drop: { itemId: 8 },
  },
  /** That players stand on it is up to the game, like all walking */
  woodenPlatform: { id: 10, name: 'wooden platform', hitPoints: 3, solid: false },
  /** These make a part of the world someone's own: `size` is how many tiles wide, and it can cover that squared */
  smallLock: {
    id: 11,
    name: 'small lock',
    hitPoints: 8,
    behaviors: [{ type: 'areaLock', size: 5 }],
    drop: { mode: 'inventory' },
  },
  mediumLock: {
    id: 12,
    name: 'medium lock',
    hitPoints: 10,
    behaviors: [{ type: 'areaLock', size: 7 }],
    drop: { mode: 'inventory' },
  },
  bigLock: {
    id: 13,
    name: 'big lock',
    hitPoints: 12,
    behaviors: [{ type: 'areaLock', size: 11 }],
    drop: { mode: 'inventory' },
  },
  woodBlock: { id: 14, name: 'wood block', hitPoints: 5 },
  woodBackground: { id: 15, name: 'wood background', hitPoints: 4, layer: 'wall' },
  sign: { id: 16, name: 'sign', hitPoints: 3, solid: false, behaviors: [{ type: 'sign' }] },
  brickBlock: { id: 17, name: 'brick block', hitPoints: 8 },
  brickWall: { id: 18, name: 'brick wall', hitPoints: 5, layer: 'wall' },
  stoneBrick: { id: 19, name: 'stone brick', hitPoints: 9 },
  stoneWall: { id: 20, name: 'stone wall', hitPoints: 6, layer: 'wall' },
} satisfies Record<string, BlockData>;
