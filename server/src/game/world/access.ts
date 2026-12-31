import type { Block } from '@/game/blocks/Block';
import type { WorldAccess } from '@/game/protocol';

// What a player may change in a world. Without a world lock, that is everything.

/**
 * Whether a player may hit this block. A world lock only gives way to its owner.
 * `anywhere` is for someone who may do so in every world, as if it were theirs.
 */
export function mayHit({ owner, role }: WorldAccess, block: Block, anywhere: boolean): boolean {
  if (owner === null || anywhere) return true;
  return block.locksWorld ? role === 'owner' : role !== 'visitor';
}

/** Same for placing it. There can only be one world lock. */
export function mayPlace({ owner, role }: WorldAccess, block: Block, anywhere: boolean): boolean {
  if (owner === null) return true;
  return (role !== 'visitor' || anywhere) && !block.locksWorld;
}
