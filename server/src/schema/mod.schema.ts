import { z } from 'zod';
import { isPermission } from '@/config/permissions';
import { ITEM_CATEGORIES } from '@/game/items/modItems';
import { UsernameSchema } from '@/schema/account.schema';

export const SetPowerSchema = z.object({ key: z.string().refine(isPermission, 'Unknown power'), active: z.boolean() });

/** Null for the player's own name */
export const SetAliasSchema = z.object({ alias: UsernameSchema.nullable() });

/** In the address, so everything arrives as text */
export const FindItemsSchema = z.object({
  search: z.string().max(50).default(''),
  category: z.enum(ITEM_CATEGORIES).optional(),
  cursor: z.coerce.number().int().optional(),
});

export const AddItemSchema = z.object({ itemId: z.int() });

export const AddGemsSchema = z.object({ amount: z.int() });
