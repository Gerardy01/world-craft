import type { FriendListsReturn } from '@/interfaces/IFriend';
import type { WorldServer } from '@/realtime/WorldServer';
import type { IFriendService } from '@/services/friend.service';
import { NotValid } from '@/utils/exceptions';

/** The player that does something, from their access token */
interface Player {
  accountId: string;
  username: string | null;
}

export interface IFriendOrchestration {
  /** These all return how the player's lists are afterwards, and let the other player know */
  sendRequest(player: Player, username: string): Promise<FriendListsReturn>;
  acceptRequest(player: Player, senderId: string): Promise<FriendListsReturn>;
  declineRequest(player: Player, senderId: string): Promise<FriendListsReturn>;
  removeFriend(player: Player, friendId: string): Promise<FriendListsReturn>;
}

export class FriendOrchestration implements IFriendOrchestration {
  constructor(
    private friendService: IFriendService,
    private worldServer: Pick<WorldServer, 'tellFriendsChanged'>
  ) {}

  async sendRequest({ accountId, username: ownName }: Player, username: string): Promise<FriendListsReturn> {
    // Others would see a request from nobody
    if (!ownName) throw new NotValid('Pick a username first', 'FRIEND007');
    const { receiverId, accepted } = await this.friendService.sendRequest(accountId, username);
    this.worldServer.tellFriendsChanged(receiverId, { type: accepted ? 'accepted' : 'requested', username: ownName });
    return await this.friendService.getLists(accountId);
  }

  async acceptRequest({ accountId, username }: Player, senderId: string): Promise<FriendListsReturn> {
    await this.friendService.acceptRequest(accountId, senderId);
    this.worldServer.tellFriendsChanged(senderId, { type: 'accepted', username: username ?? '' });
    return await this.friendService.getLists(accountId);
  }

  async declineRequest({ accountId }: Player, senderId: string): Promise<FriendListsReturn> {
    await this.friendService.declineRequest(accountId, senderId);
    // Without a word about it: only so that they can ask again
    this.worldServer.tellFriendsChanged(senderId, null);
    return await this.friendService.getLists(accountId);
  }

  async removeFriend({ accountId }: Player, friendId: string): Promise<FriendListsReturn> {
    await this.friendService.removeFriend(accountId, friendId);
    // Without a word about it, like declining
    this.worldServer.tellFriendsChanged(friendId, null);
    return await this.friendService.getLists(accountId);
  }
}
