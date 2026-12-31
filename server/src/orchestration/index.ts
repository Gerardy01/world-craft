import { AuthOrchestration } from '@/orchestration/auth.orchestration';
import { FriendOrchestration } from '@/orchestration/friend.orchestration';
import { worldServer } from '@/realtime';
import { accountService, authService, friendService, notificationService } from '@/services';

/** For what needs several services. A controller that needs only one uses it directly. */
export const authOrchestration = new AuthOrchestration(
  accountService,
  authService,
  notificationService,
  worldServer
);
export const friendOrchestration = new FriendOrchestration(friendService, worldServer);
