import { z } from 'zod';
import { isPermission } from '@/config/permissions';
import { UsernameSchema } from '@/schema/account.schema';

export const SetPowerSchema = z.object({ key: z.string().refine(isPermission, 'Unknown power'), active: z.boolean() });

/** Null for the player's own name */
export const SetAliasSchema = z.object({ alias: UsernameSchema.nullable() });

export const AddItemSchema = z.object({ itemId: z.int() });

export const AddGemsSchema = z.object({ amount: z.int() });
