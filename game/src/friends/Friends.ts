import type { ApiClient, Friend, FriendLists, FriendRequest } from '../api/ApiClient';

/** What another player is to this one. */
export type Relation =
  | { type: 'none' }
  | { type: 'friend'; friend: Friend }
  /** Asked by this player, or by the other one. */
  | { type: 'sent' | 'received'; request: FriendRequest };

const EMPTY: FriendLists = { friends: [], received: [], sent: [] };

/** The player's friends and open requests, as last heard from the server. */
export class Friends {
  private readonly api: ApiClient;
  private readonly listeners = new Set<() => void>();
  private lists = EMPTY;
  /** Goes up with every question: an answer to an earlier one may be older. */
  private asked = 0;
  /** Friends who moved since the last question, whose answer may not know that yet. */
  private moved = new Map<string, string | null>();

  constructor(api: ApiClient) {
    this.api = api;
  }

  get friends(): FriendLists['friends'] {
    return this.lists.friends;
  }

  /** Requests for this player to answer. */
  get received(): FriendLists['received'] {
    return this.lists.received;
  }

  getRelation(username: string): Relation {
    const { friends, received, sent } = this.lists;
    const isThem = (other: { username: string }) => other.username === username;
    const friend = friends.find(isThem);
    if (friend) return { type: 'friend', friend };
    const theirs = received.find(isThem);
    if (theirs) return { type: 'received', request: theirs };
    const own = sent.find(isThem);
    return own ? { type: 'sent', request: own } : { type: 'none' };
  }

  /** Calls `listener` with every change, until `signal` is aborted. */
  onChange(listener: () => void, signal: AbortSignal): void {
    this.listeners.add(listener);
    signal.addEventListener('abort', () => this.listeners.delete(listener));
  }

  /** A friend entered a world, or stopped playing if that is null. */
  setWorld(accountId: string, world: string | null): void {
    this.moved.set(accountId, world);
    this.update(this.lists);
  }

  /** Requests also expire by themselves, so call this before showing them. Doesn't throw. */
  async refresh(): Promise<void> {
    try {
      await this.ask(this.api.getFriends());
    } catch (error) {
      console.warn('Could not get the friends', error);
    }
  }

  /** These throw an ApiError with a message for the player. */
  request = (username: string): Promise<void> => this.change(this.api.requestFriend(username));
  accept = (accountId: string): Promise<void> => this.change(this.api.acceptFriend(accountId));
  decline = (accountId: string): Promise<void> => this.change(this.api.declineFriend(accountId));
  remove = (accountId: string): Promise<void> => this.change(this.api.removeFriend(accountId));

  private async change(answer: Promise<FriendLists>): Promise<void> {
    try {
      await this.ask(answer);
    } catch (error) {
      // It may have been refused for something this player didn't know about yet.
      void this.refresh();
      throw error;
    }
  }

  private async ask(answer: Promise<FriendLists>): Promise<void> {
    const number = ++this.asked;
    this.moved = new Map();
    const lists = await answer;
    if (number === this.asked) this.update(lists);
  }

  private update(answer: FriendLists): void {
    const friends = answer.friends.map((friend) => {
      const world = this.moved.get(friend.id);
      return world === undefined ? friend : { ...friend, world };
    });
    const lists = { ...answer, friends };
    if (JSON.stringify(lists) === JSON.stringify(this.lists)) return;
    this.lists = lists;
    for (const listener of [...this.listeners]) listener();
  }
}
