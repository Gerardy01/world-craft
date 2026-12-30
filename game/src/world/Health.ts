/** Hit points that are fully restored a while after the last damage, like those of blocks. */
export class Health {
  private readonly max: number;
  private readonly restoreTime: number;
  private damageTaken = 0;
  private lastDamageAt = 0;

  /** `restoreTime` is in ms. */
  constructor(max: number, restoreTime: number) {
    this.max = max;
    this.restoreTime = restoreTime;
  }

  /** Returns whether this used up the last hit points. `now` is in ms. */
  takeDamage(amount: number, now: number): boolean {
    if (now - this.lastDamageAt >= this.restoreTime) this.damageTaken = 0;
    this.damageTaken += amount;
    this.lastDamageAt = now;
    return this.damageTaken >= this.max;
  }

  restore(): void {
    this.damageTaken = 0;
  }
}
