import type { PlayerStats } from '@/game/items/stats';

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

/** The settings of an item to equip, as written in EQUIPMENT_DATA. */
export interface EquipmentData {
  id: number;
  name: string;
  slot: EquipmentSlot;
  /** Added to the player's stats while equipped */
  bonus: Partial<PlayerStats>;
}

/**
 * Everything players can equip. The game has the same items in game/src/items/equipmentData.ts,
 * with how they look: change both.
 *
 * Blocks are items too, under their own id; so ids here start at 1001. They are saved with the
 * players' items: never reuse or renumber them.
 */
export const EQUIPMENT_DATA = {
  // On top of the 1 of a bare hand, so 1.4 in total
  pickaxe: { id: 1001, name: 'pickaxe', slot: 'hand', bonus: { hitPower: 0.4 } },
  sword: { id: 1002, name: 'sword', slot: 'hand', bonus: {} },
  tShirt: { id: 1003, name: 't-shirt', slot: 'clothes', bonus: {} },
  hoodie: { id: 1004, name: 'hoodie', slot: 'clothes', bonus: {} },
  jeans: { id: 1005, name: 'jeans', slot: 'pants', bonus: {} },
  trackPants: { id: 1006, name: 'track pants', slot: 'pants', bonus: {} },
  sneakers: { id: 1007, name: 'sneakers', slot: 'shoes', bonus: { walkSpeed: 0.2 } },
  boots: { id: 1008, name: 'boots', slot: 'shoes', bonus: { walkSpeed: 0.5 } },
  spikyHair: { id: 1009, name: 'spiky hair', slot: 'hair', bonus: {} },
  longHair: { id: 1010, name: 'long hair', slot: 'hair', bonus: {} },
  cap: { id: 1011, name: 'cap', slot: 'hat', bonus: {} },
  crown: { id: 1012, name: 'crown', slot: 'hat', bonus: {} },
  glasses: { id: 1013, name: 'glasses', slot: 'face', bonus: {} },
  sunglasses: { id: 1014, name: 'sunglasses', slot: 'face', bonus: {} },
  amulet: { id: 1015, name: 'amulet', slot: 'neck', bonus: {} },
  scarf: { id: 1016, name: 'scarf', slot: 'neck', bonus: {} },
  bowlCut: { id: 1017, name: 'bowl cut', slot: 'hair', bonus: {} },
  spiralGlasses: { id: 1018, name: 'spiral glasses', slot: 'face', bonus: {} },
  wings: { id: 1019, name: 'wings', slot: 'back', bonus: { airJumps: 1 } },
  cupidWing: { id: 1020, name: 'cupid wing', slot: 'back', bonus: { airJumps: 1 } },
  cape: { id: 1021, name: 'cape', slot: 'back', bonus: { airJumps: 1 } },
  paladinHelmet: { id: 1022, name: 'paladin helmet', slot: 'hat', bonus: {} },
  paladinArmor: { id: 1023, name: 'paladin armor', slot: 'clothes', bonus: {} },
  paladinGreaves: { id: 1024, name: 'paladin greaves', slot: 'pants', bonus: {} },
  paladinBoots: { id: 1025, name: 'paladin boots', slot: 'shoes', bonus: {} },
  anubisAura: { id: 1026, name: 'anubis aura', slot: 'back', bonus: { airJumps: 1 } },
  anubisMask: { id: 1027, name: 'anubis mask', slot: 'hat', bonus: {} },
  goldenPickaxe: { id: 1028, name: 'golden pickaxe', slot: 'hand', bonus: { hitPower: 0.4 } },
} satisfies Record<string, EquipmentData>;
