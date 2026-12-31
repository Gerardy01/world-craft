import type { BlockData } from './Block';

/**
 * Every block in the game. See BlockData for what each setting does. The server has the
 * rules of the same blocks in server/src/game/blocks/blockData.ts, and there also what they
 * drop: a new block, or other hit points, go in both.
 *
 * Ids are in saved worlds: never reuse or renumber them. 0 is taken by air.
 */
export const BLOCK_DATA = {
  dirt: {
    id: 1,
    name: 'dirt',
    hitPoints: 4,
    smartTile: {
      middle: 'blocks/dirt/middle.png',
      top: 'blocks/dirt/top.png',
      bottom: 'blocks/dirt/bottom.png',
      left: 'blocks/dirt/left.png',
      right: 'blocks/dirt/right.png',
      topLeft: 'blocks/dirt/top-left.png',
      topRight: 'blocks/dirt/top-right.png',
      bottomLeft: 'blocks/dirt/bottom-left.png',
      bottomRight: 'blocks/dirt/bottom-right.png',
      innerCorners: 'blocks/dirt/inner-corners.png',
    },
    color: { base: '#8b5a2b', edge: '#6f4620' },
  },
  bedrock: {
    id: 2,
    name: 'bedrock',
    hitPoints: null,
    smartTile: {
      middle: 'blocks/bedrock/middle.png',
      top: 'blocks/bedrock/top.png',
      bottom: 'blocks/bedrock/bottom.png',
      left: 'blocks/bedrock/left.png',
      right: 'blocks/bedrock/right.png',
      topLeft: 'blocks/bedrock/top-left.png',
      topRight: 'blocks/bedrock/top-right.png',
      bottomLeft: 'blocks/bedrock/bottom-left.png',
      bottomRight: 'blocks/bedrock/bottom-right.png',
      innerCorners: 'blocks/bedrock/inner-corners.png',
    },
    color: { base: '#3c3c44', edge: '#26262c' },
  },
  /** The entrance to the world: players spawn in it, so it can't be solid or broken. */
  mainDoor: {
    id: 3,
    name: 'main door',
    hitPoints: null,
    solid: false,
    image: 'blocks/main-door.png',
    color: { base: '#e9d8a6', edge: '#7a4a1e' },
  },
  rock: {
    id: 4,
    name: 'rock',
    hitPoints: 7,
    image: 'blocks/rock.png',
    color: { base: '#9a9a9f', edge: '#6e6e74' },
  },
  lava: {
    id: 5,
    name: 'lava',
    hitPoints: 4,
    behaviors: [{ type: 'hurt', damage: 1 }, { type: 'bounce' }],
    smartTile: {
      middle: 'blocks/lava/middle.png',
      top: 'blocks/lava/top.png',
      bottom: 'blocks/lava/bottom.png',
      left: 'blocks/lava/left.png',
      right: 'blocks/lava/right.png',
      topLeft: 'blocks/lava/top-left.png',
      topRight: 'blocks/lava/top-right.png',
      bottomLeft: 'blocks/lava/bottom-left.png',
      bottomRight: 'blocks/lava/bottom-right.png',
      innerCorners: 'blocks/lava/inner-corners.png',
    },
    color: { base: '#f2641a', edge: '#b83208' },
  },
  soilWall: {
    id: 6,
    name: 'soil wall',
    hitPoints: 4,
    layer: 'wall',
    smartTile: {
      middle: 'blocks/soil-wall/middle.png',
      top: 'blocks/soil-wall/top.png',
      bottom: 'blocks/soil-wall/bottom.png',
      left: 'blocks/soil-wall/left.png',
      right: 'blocks/soil-wall/right.png',
      topLeft: 'blocks/soil-wall/top-left.png',
      topRight: 'blocks/soil-wall/top-right.png',
      bottomLeft: 'blocks/soil-wall/bottom-left.png',
      bottomRight: 'blocks/soil-wall/bottom-right.png',
      innerCorners: 'blocks/soil-wall/inner-corners.png',
    },
    color: { base: '#553a24', edge: '#452e1b' },
  },
} satisfies Record<string, BlockData>;
