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
  | 'hand';

/** What a character is made of. Left and right are its own, facing right the left is at the back. */
export type BodyPart = 'head' | 'body' | 'rightHand' | 'leftHand' | 'rightFoot' | 'leftFoot';

interface BaseEquipmentData {
  id: number;
  name: string;
  /** Added to the player's stats while equipped. */
  bonus: Partial<PlayerStats>;
  /** PNG in the `public` folder: its icon, and for the hand also what is held. */
  image: string;
}

/** Something to hold, drawn for a player facing right. */
export interface HeldEquipmentData extends BaseEquipmentData {
  slot: 'hand';
  /** The pixel of the image that the player holds on to. */
  grip: { x: number; y: number };
}

/** Something to wear. */
export interface WornEquipmentData extends BaseEquipmentData {
  slot: Exclude<EquipmentSlot, 'hand'>;
  /**
   * PNGs drawn over the parts of the body, for a player facing right. Each is the size of
   * that part's image with WORN_MARGIN pixels added on every side.
   */
  worn: Partial<Record<BodyPart, string>>;
  /** For hair: the part hanging behind the player, like `worn.head`. */
  behind?: string;
  /** For a closed hat: hair above this row of the head's image is under it, so not shown. */
  hidesHairAbove?: number;
}

/** The settings of an item to equip, as written in EQUIPMENT_DATA. */
export type EquipmentData = HeldEquipmentData | WornEquipmentData;

/** Room around a body part in the images of what is worn on it, in pixels. */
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
    image: 'items/t-shirt/icon.png',
    worn: {
      body: 'items/t-shirt/body.png',
      rightHand: 'items/t-shirt/right-hand.png',
      leftHand: 'items/t-shirt/left-hand.png',
    },
  },
  hoodie: {
    id: 1004,
    name: 'hoodie',
    slot: 'clothes',
    bonus: {},
    image: 'items/hoodie/icon.png',
    worn: {
      body: 'items/hoodie/body.png',
      rightHand: 'items/hoodie/right-hand.png',
      leftHand: 'items/hoodie/left-hand.png',
    },
  },
  jeans: {
    id: 1005,
    name: 'jeans',
    slot: 'pants',
    bonus: {},
    image: 'items/jeans/icon.png',
    worn: {
      body: 'items/jeans/body.png',
      rightFoot: 'items/jeans/right-foot.png',
      leftFoot: 'items/jeans/left-foot.png',
    },
  },
  trackPants: {
    id: 1006,
    name: 'track pants',
    slot: 'pants',
    bonus: {},
    image: 'items/track-pants/icon.png',
    worn: {
      body: 'items/track-pants/body.png',
      rightFoot: 'items/track-pants/right-foot.png',
      leftFoot: 'items/track-pants/left-foot.png',
    },
  },
  sneakers: {
    id: 1007,
    name: 'sneakers',
    slot: 'shoes',
    bonus: { walkSpeed: 0.2 },
    image: 'items/sneakers/icon.png',
    worn: {
      rightFoot: 'items/sneakers/right-foot.png',
      leftFoot: 'items/sneakers/left-foot.png',
    },
  },
  boots: {
    id: 1008,
    name: 'boots',
    slot: 'shoes',
    bonus: { walkSpeed: 0.5 },
    image: 'items/boots/icon.png',
    worn: {
      rightFoot: 'items/boots/right-foot.png',
      leftFoot: 'items/boots/left-foot.png',
    },
  },
  spikyHair: {
    id: 1009,
    name: 'spiky hair',
    slot: 'hair',
    bonus: {},
    image: 'items/spiky-hair/icon.png',
    worn: { head: 'items/spiky-hair/head.png' },
    behind: 'items/spiky-hair/behind.png',
  },
  longHair: {
    id: 1010,
    name: 'long hair',
    slot: 'hair',
    bonus: {},
    image: 'items/long-hair/icon.png',
    worn: { head: 'items/long-hair/head.png' },
    behind: 'items/long-hair/behind.png',
  },
  cap: {
    id: 1011,
    name: 'cap',
    slot: 'hat',
    bonus: {},
    image: 'items/cap/icon.png',
    worn: { head: 'items/cap/head.png' },
    hidesHairAbove: 7,
  },
  crown: {
    id: 1012,
    name: 'crown',
    slot: 'hat',
    bonus: {},
    image: 'items/crown/icon.png',
    worn: { head: 'items/crown/head.png' },
  },
  glasses: {
    id: 1013,
    name: 'glasses',
    slot: 'face',
    bonus: {},
    image: 'items/glasses/icon.png',
    worn: { head: 'items/glasses/head.png' },
  },
  sunglasses: {
    id: 1014,
    name: 'sunglasses',
    slot: 'face',
    bonus: {},
    image: 'items/sunglasses/icon.png',
    worn: { head: 'items/sunglasses/head.png' },
  },
  amulet: {
    id: 1015,
    name: 'amulet',
    slot: 'neck',
    bonus: {},
    image: 'items/amulet/icon.png',
    worn: { body: 'items/amulet/body.png' },
  },
  scarf: {
    id: 1016,
    name: 'scarf',
    slot: 'neck',
    bonus: {},
    image: 'items/scarf/icon.png',
    worn: { body: 'items/scarf/body.png' },
  },
  bowlCut: {
    id: 1017,
    name: 'bowl cut',
    slot: 'hair',
    bonus: {},
    image: 'items/bowl-cut/icon.png',
    worn: { head: 'items/bowl-cut/head.png' },
  },
  spiralGlasses: {
    id: 1018,
    name: 'spiral glasses',
    slot: 'face',
    bonus: {},
    image: 'items/spiral-glasses/icon.png',
    worn: { head: 'items/spiral-glasses/head.png' },
  },
} satisfies Record<string, EquipmentData>;
