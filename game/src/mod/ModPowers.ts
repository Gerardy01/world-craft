import type { PlayerStats } from '../items/stats';
import type { Permission, Power } from '../net/protocol';

/** What the player may do because of their role, and which of that is switched on. The server decides. */
export class ModPowers {
  private readonly onChange: () => void;
  private powers: Power[] = [];

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  /** Empty for most players. */
  get list(): readonly Power[] {
    return this.powers;
  }

  /** Whether they may do this, and if it can be switched on, whether it is. */
  has(key: Permission): boolean {
    return this.powers.some((power) => power.key === key && power.active);
  }

  /** The name that others see instead of the player's own, if any. */
  get alias(): string | null {
    return this.powers.find(({ key }) => key === 'changeName')?.alias ?? null;
  }

  /** To add to the stats of the player. */
  get bonuses(): Partial<PlayerStats>[] {
    return this.powers.filter(({ active }) => active).map(({ bonus }) => bonus ?? {});
  }

  /** What the server says they can do. */
  reset(powers: Power[]): void {
    this.powers = powers;
    this.onChange();
  }

  /** Call once the server agreed. */
  set(key: Permission, active: boolean): void {
    this.reset(this.powers.map((power) => (power.key === key ? { ...power, active } : power)));
  }
}
