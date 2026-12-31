import { z } from 'zod';

export const SendFriendRequestSchema = z.object({ username: z.string().min(1).max(20) });

/** `accountId` is of the other player: who sent the request, or the friend to remove */
export const OtherPlayerSchema = z.object({ accountId: z.uuid().toLowerCase() });
