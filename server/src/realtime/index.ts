import { WorldServer } from '@/realtime/WorldServer';
import { accountService, friendService, itemService, progressService, roleService, worldService } from '@/services';

export const worldServer = new WorldServer(
  worldService,
  itemService,
  accountService,
  progressService,
  friendService,
  roleService
);
