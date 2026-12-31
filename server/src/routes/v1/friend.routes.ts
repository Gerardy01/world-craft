import { Router } from 'express';
import FriendController from '@/controller/friend.controller';
import { OtherPlayerSchema, SendFriendRequestSchema } from '@/schema/friend.schema';
import { authenticate, validateRequest } from '@/utils/middleware';
import { friendRequestLimiter } from '@/utils/rateLimit';

const friendRoutes = Router();

friendRoutes.use(authenticate);
friendRoutes.get('/', FriendController.getLists);
friendRoutes.post(
  '/request',
  friendRequestLimiter,
  validateRequest(SendFriendRequestSchema),
  FriendController.sendRequest
);
friendRoutes.post('/accept', validateRequest(OtherPlayerSchema), FriendController.acceptRequest);
friendRoutes.post('/decline', validateRequest(OtherPlayerSchema), FriendController.declineRequest);
friendRoutes.post('/remove', validateRequest(OtherPlayerSchema), FriendController.removeFriend);

export default friendRoutes;
