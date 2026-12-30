import { WorldServer } from '@/realtime/WorldServer';
import { itemService, progressService, worldService } from '@/services';

export const worldServer = new WorldServer(worldService, itemService, progressService);
