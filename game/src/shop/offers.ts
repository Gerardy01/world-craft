import { BLOCK_DATA } from '../blocks/blockData';

/** Something the shop sells. */
export interface ShopOffer {
  /** What the server is asked for when buying it. */
  id: string;
  itemId: number;
  /** How many the player gets at a time. */
  count: number;
  /** In gems. */
  price: number;
}

// The server has the same in server/src/game/shop/offers.ts: change both.
export const SHOP_OFFERS: readonly ShopOffer[] = [
  { id: 'worldLock', itemId: BLOCK_DATA.worldLock.id, count: 1, price: 2000 },
];

/** How many gems are in each pack. Only to look at for now, as there is no way to pay. */
export const GEM_PACKS: readonly number[] = [1000, 5000, 10000, 50000, 100000];
