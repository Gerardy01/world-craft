import type { FriendsWithWorldsReturn } from '@/interfaces/IFriend';
import type { WorldServer } from '@/realtime/WorldServer';
import type { IFriendService } from '@/services/friend.service';
import { NotValid } from '@/utils/exceptions';

/** The player that does something, from their access token */
interface Player {
  accountId: string;
  username: string | null;
}

export interface IFriendOrchestration {
  getLists(accountId: string): Promise<FriendsWithWorldsReturn>;
  /** These all return how the player's lists are afterwards, and let the other player know */
  sendRequest(player: Player, username: string): Promise<FriendsWithWorldsReturn>;
  acceptRequest(player: Player, senderId: string): Promise<FriendsWithWorldsReturn>;
  declineRequest(player: Player, senderId: string): Promise<FriendsWithWorldsReturn>;
  removeFriend(player: Player, friendId: string): Promise<FriendsWithWorldsReturn>;
}

export class FriendOrchestration implements IFriendOrchestration {
  constructor(
    private friendService: IFriendService,
    private worldServer: Pick<WorldServer, 'tellFriendsChanged' | 'getWorldName'>
  ) {}

  async getLists(accountId: string): Promise<FriendsWithWorldsReturn> {
    const lists = await this.friendService.getLists(accountId);
    const friends = lists.friends.map((friend) => ({ ...friend, world: this.worldServer.getWorldName(friend.id) }));
    return { ...lists, friends };
  }

  async sendRequest({ accountId, username: ownName }: Player, username: string): Promise<FriendsWithWorldsReturn> {
    // Others would see a request from nobody
    if (!ownName) throw new NotValid('Pick a username first', 'FRIEND007');
    const { receiverId, accepted } = await this.friendService.sendRequest(accountId, username);
    this.worldServer.tellFriendsChanged(receiverId, { type: accepted ? 'accepted' : 'requested', username: ownName });
    return await this.getLists(accountId);
  }

  async acceptRequest({ accountId, username }: Player, senderId: string): Promise<FriendsWithWorldsReturn> {
    await this.friendService.acceptRequest(accountId, senderId);
    this.worldServer.tellFriendsChanged(senderId, { type: 'accepted', username: username ?? '' });
    return await this.getLists(accountId);
  }

  async declineRequest({ accountId }: Player, senderId: string): Promise<FriendsWithWorldsReturn> {
    await this.friendService.declineRequest(accountId, senderId);
    // Without a word about it: only so that they can ask again
    this.worldServer.tellFriendsChanged(senderId, null);
    return await this.getLists(accountId);
  }

  async removeFriend({ accountId }: Player, friendId: string): Promise<FriendsWithWorldsReturn> {
    await this.friendService.removeFriend(accountId, friendId);
    // Without a word about it, like declining
    this.worldServer.tellFriendsChanged(friendId, null);
    return await this.getLists(accountId);
  }
}
