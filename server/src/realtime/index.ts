import { WorldServer } from '@/realtime/WorldServer';
import { friendService, itemService, progressService, roleService, worldService } from '@/services';

export const worldServer = new WorldServer(worldService, itemService, progressService, friendService, roleService);
