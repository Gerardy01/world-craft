/** What equipment can change about a player. */
export interface PlayerStats {
  /** Hit points a block loses with each hit. */
  hitPower: number;
  /**
   * Times PLAYER_WALK_SPEED. The server refuses moves over 1.5 times PLAYER_BOUNCE_SIDE_SPEED,
   * so raise that limit before going above 2.
   */
  walkSpeed: number;
  /** Jumps they can do in the air, after the one from the ground. */
  airJumps: number;
}

/** A player without any equipment. */
export const BASE_STATS: Readonly<PlayerStats> = { hitPower: 1, walkSpeed: 1, airJumps: 0 };
