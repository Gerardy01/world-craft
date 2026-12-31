import type { Block } from '@/game/blocks/Block';
import type { WorldAccess } from '@/game/protocol';

// What a player may change in a world. Without a world lock, that is everything.

/** Whether a player may hit this block. A world lock only gives way to its owner. */
export function mayHit({ owner, role }: WorldAccess, block: Block): boolean {
  if (owner === null) return true;
  return block.locksWorld ? role === 'owner' : role !== 'visitor';
}

/** Whether a player may place this block. There can only be one world lock. */
export function mayPlace({ owner, role }: WorldAccess, block: Block): boolean {
  if (owner === null) return true;
  return role !== 'visitor' && !block.locksWorld;
}
