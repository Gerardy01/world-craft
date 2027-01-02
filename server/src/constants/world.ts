import type { BlockName } from '@/game/blocks/blocks';

/** Size of a new world, in tiles */
export const WORLD_WIDTH = 100;
export const WORLD_HEIGHT = 65;

/** Rows of tiles in a new world that are made of the same blocks */
export interface GroundLayer {
  rows: number;
  block: BlockName;
  /** Takes the place of `block` in this share of the tiles. The first one that does wins. */
  mixedIn?: { block: BlockName; chance: number }[];
  /** Behind all of that */
  wall?: BlockName;
}

/** The ground of a new world, from the surface down to its last row. Above it is air. */
export const GROUND: readonly GroundLayer[] = [
  { rows: 1, block: 'dirt', wall: 'soilWall' },
  { rows: 32, block: 'dirt', mixedIn: [{ block: 'rock', chance: 0.02 }], wall: 'soilWall' },
  {
    rows: 3,
    block: 'dirt',
    mixedIn: [
      { block: 'lava', chance: 0.7 },
      { block: 'rock', chance: 0.02 },
    ],
    wall: 'soilWall',
  },
  { rows: 5, block: 'bedrock' },
];

/** Where players arrive: on the surface, with something under it that can't be dug away */
export const SPAWN: Record<'block' | 'under', BlockName> = { block: 'mainDoor', under: 'bedrock' };

export const WORLD_NAME_MAX_LENGTH = 24;
