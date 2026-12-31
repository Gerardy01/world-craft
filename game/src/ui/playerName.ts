import type { PlayerTag } from '../net/protocol';
import './playerName.css';

/**
 * Gives an element the look of a player's name: the color of their role, and then with an @ in front. Without
 * one it is green for who locked the world, and light green for co-admins. The text is up to the caller.
 */
export function showPlayerTag({ classList, style }: HTMLElement, { roleColor, owner, coAdmin }: PlayerTag): void {
  classList.add('player-name');
  classList.toggle('with-role', roleColor !== null);
  classList.toggle('dark', roleColor !== null && isDark(roleColor));
  style.color = roleColor ?? '';
  classList.toggle('world-owner', owner);
  classList.toggle('co-admin', coAdmin);
}

/** Whether a color like '#4b0082' needs something light around it. */
function isDark(color: string): boolean {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return 0.299 * red + 0.587 * green + 0.114 * blue < 110;
}
