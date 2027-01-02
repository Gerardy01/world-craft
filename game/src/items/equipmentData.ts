import type { PlayerStats } from './stats';

/** Where a player wears something. Each place holds one item. */
export type EquipmentSlot =
  | 'hair'
  | 'hat'
  | 'face'
  | 'neck'
  | 'clothes'
  | 'pants'
  | 'shoes'
  | 'back'
  | 'hand';

/** What a character is made of. Left and right are its own, facing right the left is at the back. */
export type BodyPart = 'head' | 'body' | 'rightHand' | 'leftHand' | 'rightFoot' | 'leftFoot';

interface BaseEquipmentData {
  id: number;
  name: string;
  /** Added to the player's stats while equipped. */
  bonus: Partial<PlayerStats>;
  /** PNG in the `public` folder. For the hand it is both the icon and what is held; for the rest see WORN_SPRITES. */
  image: string;
}

/** Little stars that twinkle on what is held, one at a time. */
export interface SparkleData {
  /** PNG in the `public` folder: a row of square frames of `size` pixels, from the start of a twinkle to its end. */
  image: string;
  size: number;
  frames: number;
  /** How long each frame shows, in ms. */
  frameTime: number;
  /** Time between two twinkles, in ms. */
  pause: number;
  /** The pixels of the held image that they are on, in turn. */
  points: { x: number; y: number }[];
}

/** Something to hold, drawn for a player facing right. */
export interface HeldEquipmentData extends BaseEquipmentData {
  slot: 'hand';
  /** The pixel of the image that the player holds on to. */
  grip: { x: number; y: number };
  sparkle?: SparkleData;
  hitEffect?: HitEffectData;
}

/** How something on the back moves: like wings, or hanging down and blown by the wind. See BACK_MOTIONS. */
export type BackMotion = 'flap' | 'hang';

/** What an item shows when the player hits, see hitEffects.ts. */
export type HitEffectData =
  /** Goes to what they hit, like breathing fire. */
  | {
      type: 'stream';
      /** PNG in the `public` folder: a row of frames of 16x16, from a fresh puff to one falling apart. */
      image: string;
      /** The pixel of the overlay's frames, or of the held image, that it comes from. */
      from: { x: number; y: number };
    }
  /** Flies off what they hit. */
  | {
      type: 'sparks';
      /** PNG in the `public` folder: a row of square frames of `size` pixels, that a spark goes through. */
      image: string;
      size: number;
      /** How many for each hit. */
      count: number;
    };

/** A moving picture in front of a player, drawn for one facing right. */
export interface OverlayData {
  /** PNG in the `public` folder: a row of frames of this size, in pixels, that keep repeating. */
  image: string;
  width: number;
  height: number;
  frames: number;
  /** How long each frame shows, in ms. */
  frameTime: number;
  /** The pixel of a frame that goes `above` the neck of the player by that many pixels. */
  root: { x: number; y: number };
  above: number;
  /** How far it floats up and down, in pixels. */
  float: number;
  /** How much larger it gets for a moment by jumping in the air: 0.5 is half its size on top. */
  growth: number;
  hitEffect?: HitEffectData;
}

/** Something to wear. */
export interface WornEquipmentData extends BaseEquipmentData {
  slot: Exclude<EquipmentSlot, 'hand'>;
  /** For something closed over the head: hair above this row of the head's image is under it, so not shown. */
  hidesHairAbove?: number;
  /** For something on the back. Defaults to 'flap'. */
  motion?: BackMotion;
  /** Shown besides the sprites in `image`. */
  overlay?: OverlayData;
}

/** The settings of an item to equip, as written in EQUIPMENT_DATA. */
export type EquipmentData = HeldEquipmentData | WornEquipmentData;

/**
 * What a sprite of something worn goes on. 'behind' is for hair: it moves with the head, but behind the whole player.
 * 'back' moves with the body, also behind all of it, and has a `motion`. 'farBack' is the wing on the other side,
 * smaller and mirrored: it spreads to the right.
 */
export type WornSprite = BodyPart | 'behind' | 'back' | 'farBack';

/**
 * The PNG of something to wear is a row of cells of this size, in pixels. The first has its
 * icon, of 32x32, and the next ones the sprites below. All are in the top left of their cell.
 */
export const WORN_CELL = { width: 64, height: 48 };

/**
 * The sprites in the cells after the icon, by slot, for a player facing right. They are drawn over
 * that part of the body. The last ones can be left out, by making the PNG shorter.
 */
export const WORN_SPRITES: Record<WornEquipmentData['slot'], readonly WornSprite[]> = {
  hair: ['head', 'behind'],
  hat: ['head'],
  face: ['head'],
  neck: ['body'],
  clothes: ['body', 'rightHand', 'leftHand'],
  pants: ['body', 'rightFoot', 'leftFoot'],
  shoes: ['rightFoot', 'leftFoot'],
  back: ['back', 'farBack', 'body'],
};

/** The pixel of a 'back' sprite's cell that sits on the back of the player, and that it turns around. */
export const BACK_ROOT = { x: 40, y: 30 };
/** Same for a 'farBack' sprite. */
export const FAR_BACK_ROOT = { x: 24, y: 30 };

/** The top left of a body part's own sprite is this far into the cells of what is worn on it, in pixels. */
export const WORN_MARGIN = 12;

/**
 * Everything players can equip. The server has the same items, without how they look, in
 * server/src/game/items/equipmentData.ts: change both.
 *
 * Blocks are items too, under their own id; so ids here
 * start at 1001. They are saved with the players' items: never reuse or renumber them.
 */
export const EQUIPMENT_DATA = {
  pickaxe: {
    id: 1001,
    name: 'pickaxe',
    slot: 'hand',
    // On top of the 1 of a bare hand, so 1.4 in total.
    bonus: { hitPower: 0.4 },
    image: 'items/pickaxe.png',
    grip: { x: 4, y: 11 },
  },
  sword: {
    id: 1002,
    name: 'sword',
    slot: 'hand',
    bonus: {},
    image: 'items/sword.png',
    grip: { x: 3, y: 12 },
  },
  tShirt: {
    id: 1003,
    name: 't-shirt',
    slot: 'clothes',
    bonus: {},
    image: 'items/t-shirt.png',
  },
  hoodie: {
    id: 1004,
    name: 'hoodie',
    slot: 'clothes',
    bonus: {},
    image: 'items/hoodie.png',
  },
  jeans: {
    id: 1005,
    name: 'jeans',
    slot: 'pants',
    bonus: {},
    image: 'items/jeans.png',
  },
  trackPants: {
    id: 1006,
    name: 'track pants',
    slot: 'pants',
    bonus: {},
    image: 'items/track-pants.png',
  },
  sneakers: {
    id: 1007,
    name: 'sneakers',
    slot: 'shoes',
    bonus: { walkSpeed: 0.2 },
    image: 'items/sneakers.png',
  },
  boots: {
    id: 1008,
    name: 'boots',
    slot: 'shoes',
    bonus: { walkSpeed: 0.5 },
    image: 'items/boots.png',
  },
  spikyHair: {
    id: 1009,
    name: 'spiky hair',
    slot: 'hair',
    bonus: {},
    image: 'items/spiky-hair.png',
  },
  longHair: {
    id: 1010,
    name: 'long hair',
    slot: 'hair',
    bonus: {},
    image: 'items/long-hair.png',
  },
  cap: {
    id: 1011,
    name: 'cap',
    slot: 'hat',
    bonus: {},
    image: 'items/cap.png',
    hidesHairAbove: 7,
  },
  crown: {
    id: 1012,
    name: 'crown',
    slot: 'hat',
    bonus: {},
    image: 'items/crown.png',
  },
  glasses: {
    id: 1013,
    name: 'glasses',
    slot: 'face',
    bonus: {},
    image: 'items/glasses.png',
  },
  sunglasses: {
    id: 1014,
    name: 'sunglasses',
    slot: 'face',
    bonus: {},
    image: 'items/sunglasses.png',
  },
  amulet: {
    id: 1015,
    name: 'amulet',
    slot: 'neck',
    bonus: {},
    image: 'items/amulet.png',
  },
  scarf: {
    id: 1016,
    name: 'scarf',
    slot: 'neck',
    bonus: {},
    image: 'items/scarf.png',
  },
  bowlCut: {
    id: 1017,
    name: 'bowl cut',
    slot: 'hair',
    bonus: {},
    image: 'items/bowl-cut.png',
  },
  spiralGlasses: {
    id: 1018,
    name: 'spiral glasses',
    slot: 'face',
    bonus: {},
    image: 'items/spiral-glasses.png',
  },
  wings: {
    id: 1019,
    name: 'wings',
    slot: 'back',
    bonus: { airJumps: 1 },
    image: 'items/wings.png',
  },
  cupidWing: {
    id: 1020,
    name: 'cupid wing',
    slot: 'back',
    bonus: { airJumps: 1 },
    image: 'items/cupid-wing.png',
  },
  cape: {
    id: 1021,
    name: 'cape',
    slot: 'back',
    bonus: { airJumps: 1 },
    image: 'items/cape.png',
    motion: 'hang',
  },
  paladinHelmet: {
    id: 1022,
    name: 'paladin helmet',
    slot: 'hat',
    bonus: {},
    image: 'items/paladin-helmet.png',
    // All of it but what hangs down behind
    hidesHairAbove: 21,
  },
  paladinArmor: {
    id: 1023,
    name: 'paladin armor',
    slot: 'clothes',
    bonus: {},
    image: 'items/paladin-armor.png',
  },
  paladinGreaves: {
    id: 1024,
    name: 'paladin greaves',
    slot: 'pants',
    bonus: {},
    image: 'items/paladin-greaves.png',
  },
  paladinBoots: {
    id: 1025,
    name: 'paladin boots',
    slot: 'shoes',
    bonus: {},
    image: 'items/paladin-boots.png',
  },
  anubisAura: {
    id: 1026,
    name: 'anubis aura',
    slot: 'back',
    bonus: { airJumps: 1 },
    image: 'items/anubis.png',
    overlay: {
      image: 'items/anubis-aura.png',
      width: 80,
      height: 68,
      frames: 6,
      frameTime: 120,
      root: { x: 39, y: 67 },
      // Right above the mouth. The picture fades out over the face.
      above: 4,
      float: 1,
      growth: 0.18,
      // From its mouth
      hitEffect: { type: 'stream', image: 'effects/red-fire.png', from: { x: 54, y: 24 } },
    },
  },
  anubisMask: {
    id: 1027,
    name: 'anubis mask',
    slot: 'hat',
    bonus: {},
    image: 'items/anubis-mask.png',
    // It covers the whole head
    hidesHairAbove: 21,
  },
  goldenPickaxe: {
    id: 1028,
    name: 'golden pickaxe',
    slot: 'hand',
    bonus: { hitPower: 0.4 },
    image: 'items/golden-pickaxe.png',
    grip: { x: 4, y: 11 },
    sparkle: {
      image: 'effects/gold-sparkle.png',
      size: 5,
      frames: 4,
      frameTime: 100,
      pause: 250,
      points: [
        { x: 7, y: 0 },
        { x: 14, y: 8 },
        { x: 13, y: 2 },
        { x: 3, y: 12 },
      ],
    },
    hitEffect: { type: 'sparks', image: 'effects/gold-sparks.png', size: 5, count: 9 },
  },
} satisfies Record<string, EquipmentData>;
