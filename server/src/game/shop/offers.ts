import { BLOCK_DATA } from '@/game/blocks/blockData';

/** Something the shop sells. */
export interface ShopOffer {
  /** What the game asks for when buying it. */
  id: string;
  itemId: number;
  /** How many the player gets at a time. */
  count: number;
  /** In gems. */
  price: number;
}

// The game has the same in game/src/shop/offers.ts: change both.
export const SHOP_OFFERS: readonly ShopOffer[] = [
  { id: 'worldLock', itemId: BLOCK_DATA.worldLock.id, count: 1, price: 2000 },
];
