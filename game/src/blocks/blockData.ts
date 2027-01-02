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
    smartTile: 'blocks/dirt.png',
    color: { base: '#8b5a2b', edge: '#6f4620' },
  },
  bedrock: {
    id: 2,
    name: 'bedrock',
    hitPoints: null,
    smartTile: 'blocks/bedrock.png',
    color: { base: '#3c3c44', edge: '#26262c' },
  },
  /** The entrance to the world, and the way out: players spawn in it, so it can't be solid or broken. */
  mainDoor: {
    id: 3,
    name: 'main door',
    hitPoints: null,
    solid: false,
    behaviors: [{ type: 'exit' }],
    image: 'blocks/main-door.png',
    color: { base: '#e9d8a6', edge: '#7a4a1e' },
  },
  rock: {
    id: 4,
    name: 'rock',
    hitPoints: 7,
    image: 'blocks/rock.png',
    connects: false,
    color: { base: '#9a9a9f', edge: '#6e6e74' },
  },
  lava: {
    id: 5,
    name: 'lava',
    hitPoints: 4,
    behaviors: [{ type: 'hurt', damage: 1 }, { type: 'bounce' }],
    smartTile: 'blocks/lava.png',
    color: { base: '#f2641a', edge: '#b83208' },
  },
  soilWall: {
    id: 6,
    name: 'soil wall',
    hitPoints: 4,
    layer: 'wall',
    smartTile: 'blocks/soil-wall.png',
    color: { base: '#553a24', edge: '#452e1b' },
  },
  worldLock: {
    id: 7,
    name: 'world lock',
    hitPoints: 15,
    behaviors: [{ type: 'worldLock' }],
    image: 'blocks/world-lock.png',
    connects: false,
    color: { base: '#facc3a', edge: '#4a2c0a' },
  },
  /** A door seen from the side, that opens for whoever is in it. */
  entrance: {
    id: 8,
    name: 'entrance',
    hitPoints: 6,
    solid: false,
    lock: { locked: false, otherId: 9 },
    image: 'blocks/entrance.png',
    opening: { frames: 5, openSound: 'doorOpen', closeSound: 'doorClose' },
    color: { base: '#96622f', edge: '#2b1a0e' },
  },
  /** Looks the same: only who can pass is different. */
  lockedEntrance: {
    id: 9,
    name: 'entrance',
    hitPoints: 6,
    solid: false,
    membersOnly: true,
    lock: { locked: true, otherId: 8 },
    image: 'blocks/entrance.png',
    opening: { frames: 5, openSound: 'doorOpen', closeSound: 'doorClose' },
    color: { base: '#96622f', edge: '#2b1a0e' },
  },
  woodenPlatform: {
    id: 10,
    name: 'wooden platform',
    hitPoints: 3,
    solid: false,
    platform: true,
    image: 'blocks/wooden-platform.png',
    color: { base: '#966234', edge: '#2b1a0e' },
  },
  /** These make a part of the world someone's own. */
  smallLock: {
    id: 11,
    name: 'small lock',
    hitPoints: 8,
    behaviors: [{ type: 'areaLock' }],
    image: 'blocks/small-lock.png',
    connects: false,
    color: { base: '#d9793a', edge: '#3a1608' },
  },
  mediumLock: {
    id: 12,
    name: 'medium lock',
    hitPoints: 10,
    behaviors: [{ type: 'areaLock' }],
    image: 'blocks/medium-lock.png',
    connects: false,
    color: { base: '#b4c2d6', edge: '#1e2638' },
  },
  bigLock: {
    id: 13,
    name: 'big lock',
    hitPoints: 12,
    behaviors: [{ type: 'areaLock' }],
    image: 'blocks/big-lock.png',
    connects: false,
    color: { base: '#2fa8d8', edge: '#0c2a3a' },
  },
} satisfies Record<string, BlockData>;
