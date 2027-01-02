import { z } from 'zod';

/** As AreaLockChange in the protocol */
export const AreaLockChangeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('shape'), shape: z.enum(['square', 'blocks']) }),
  z.object({ type: z.literal('give'), playerId: z.int() }),
  z.object({ type: z.literal('take'), name: z.string() }),
]);
