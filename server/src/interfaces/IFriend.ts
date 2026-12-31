export interface FriendReturn {
  id: string;
  username: string;
}

export interface FriendRequestReturn extends FriendReturn {
  expiresAt: Date;
}

/** Each with the name of the other player */
export interface FriendListsReturn {
  friends: FriendReturn[];
  /** Requests waiting for an answer from this player */
  received: FriendRequestReturn[];
  /** Requests of this player that others didn't answer yet */
  sent: FriendRequestReturn[];
}

export interface FriendsWithWorldsReturn extends FriendListsReturn {
  /** `world` is the name of the one they are in, or null if they aren't playing */
  friends: (FriendReturn & { world: string | null })[];
}
