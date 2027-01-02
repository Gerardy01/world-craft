// Rules of the game. It has the same values in game/src/config.ts: change both.

/** Width and height of a tile, in pixels. */
export const TILE_SIZE = 32;

/** How many tiles away from the tiles they occupy a player can hit and place blocks, in every direction. */
export const REACH = 2;

/** A damaged block is fully restored this long after its last hit, in ms, unless its data says otherwise. */
export const BLOCK_RESTORE_TIME = 7000;

/**
 * The player's collision box in pixels. It is separate from how the character is
 * drawn: it sits centred on the image and level with its bottom (the feet). With a
 * 32x32 image this leaves 6px free on the left and right, and 4px on top.
 */
export const PLAYER_HITBOX_WIDTH = 20;
export const PLAYER_HITBOX_HEIGHT = 28;

/**
 * Fastest a player moves in each direction, in pixels per second. The server refuses moves well over these.
 * Walking is without any equipment: see `walkSpeed` in PlayerStats.
 */
export const PLAYER_WALK_SPEED = 160;
export const PLAYER_JUMP_SPEED = 420;
export const PLAYER_FALL_SPEED = 800;
/** Being bounced away from a wall. */
export const PLAYER_BOUNCE_SIDE_SPEED = 260;

/** Width and height of an item floating in the world, in pixels. */
export const DROPPED_ITEM_SIZE = 16;

/** How many different items a player can offer in a trade. */
export const TRADE_SLOTS = 4;

/** Longest message in the chat, in characters. */
export const CHAT_MAX_LENGTH = 120;

/** Longest text on a sign, in characters. */
export const SIGN_MAX_LENGTH = 120;

/** The most of one item a player can carry. */
export const MAX_ITEM_COUNT = 200;

/** The most gems a player can have. Only the server needs to know. */
export const MAX_GEMS = 1_000_000_000;
