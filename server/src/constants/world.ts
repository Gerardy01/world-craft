/** Size of a new world, in tiles */
export const WORLD_WIDTH = 100;
export const WORLD_HEIGHT = 65;

/** Layer thickness, in tiles, counted from the bottom of the world up */
export const BEDROCK_LAYERS = 5;
export const DIRT_LAYERS = 36;

/** Share of the dirt that is rock instead, except in the top row */
export const ROCK_CHANCE = 0.02;
/** Lava only appears in this many of the lowest dirt layers, filling this share of them */
export const LAVA_LAYERS = 3;
export const LAVA_CHANCE = 0.7;

export const WORLD_NAME_MAX_LENGTH = 24;
