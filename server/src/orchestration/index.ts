import { AuthOrchestration } from '@/orchestration/auth.orchestration';
import { worldServer } from '@/realtime';
import { accountService, authService, notificationService } from '@/services';

/** For what needs several services. A controller that needs only one uses it directly. */
export const authOrchestration = new AuthOrchestration(
  accountService,
  authService,
  notificationService,
  worldServer
);
