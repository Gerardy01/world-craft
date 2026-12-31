import type { Permission } from '@/game/protocol';

export type RoleReturn = {
  /** Of the player's name */
  color: string;
  /** What they may do on top of what every player can */
  permissions: Permission[];
};
