export const TILE_SIZE = 32;

/** World dimensions, in tiles. */
export const WORLD_WIDTH = 100;
export const WORLD_HEIGHT = 65;

/** Layer thickness, in tiles, counted from the bottom of the world up. */
export const BEDROCK_LAYERS = 5;
export const DIRT_LAYERS = 36;

/** Share of the dirt that is rock instead, except in the top row. */
export const ROCK_CHANCE = 0.02;
/** Lava only appears in this many of the lowest dirt layers, filling this share of them. */
export const LAVA_LAYERS = 3;
export const LAVA_CHANCE = 0.7;

/**
 * The most of the world a player may see at once, in tiles, along the longer and
 * shorter side of their screen. Limits zooming out, equally on every screen size.
 */
export const MAX_VIEW_TILES_LONG = 40.6;
export const MAX_VIEW_TILES_SHORT = 18.75;

/** How many tiles away from the tiles they occupy a player can hit and place blocks, in every direction. */
export const REACH = 2;

/** A damaged block is fully restored this long after its last hit, in ms, unless its data says otherwise. */
export const BLOCK_RESTORE_TIME = 7000;

/**
 * The player's collision box in pixels. It is separate from how the character is
 * drawn: it sits centred on the image and level with its bottom (the feet). With a
 * 32x32 image this leaves 4px free on the left, right and top.
 */
export const PLAYER_HITBOX_WIDTH = 24;
export const PLAYER_HITBOX_HEIGHT = 28;

/** Width and height of an item floating in the world, in pixels. */
export const DROPPED_ITEM_SIZE = 16;
/** Items up to this many tiles outside the view are kept ready to be seen. */
export const DROPPED_ITEM_VIEW_MARGIN = 4;

export const PLAYER_HIT_POINTS = 10;
/** The player's hit points are fully restored this long after they were last hurt, in ms. */
export const PLAYER_RESTORE_TIME = 7000;
/** After being hurt, the player can't be hurt again for this long, in ms. */
export const PLAYER_HURT_COOLDOWN = 400;
