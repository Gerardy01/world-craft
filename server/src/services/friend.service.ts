import type { FriendListsReturn, FriendRequestReturn } from '@/interfaces/IFriend';
import { type Account, sequelize } from '@/models';
import type { IAccountRepository } from '@/repositories/account.repository';
import type { IFriendRepository } from '@/repositories/friend.repository';
import { DataNotFound, ExistData, NotValid } from '@/utils/exceptions';

/** A request that isn't answered is gone after this long, in ms */
const REQUEST_TIME = 3 * 24 * 60 * 60 * 1000;
/** Nobody can have more requests to answer than this */
const MAX_RECEIVED = 100;

export interface IFriendService {
  getLists(accountId: string): Promise<FriendListsReturn>;
  getFriendIds(accountId: string): Promise<string[]>;
  /**
   * Asks a player to be friends. If that player had already asked the same, they now are.
   * Returns the id of the other player.
   */
  sendRequest(senderId: string, username: string): Promise<{ receiverId: string; accepted: boolean }>;
  acceptRequest(receiverId: string, senderId: string): Promise<void>;
  /** After this the sender may ask again */
  declineRequest(receiverId: string, senderId: string): Promise<void>;
  /** For both of them */
  removeFriend(accountId: string, friendId: string): Promise<void>;
}

export class FriendService implements IFriendService {
  constructor(
    private friendRepository: IFriendRepository,
    private accountRepository: IAccountRepository
  ) {}

  async getLists(accountId: string): Promise<FriendListsReturn> {
    const [friends, received, sent] = await Promise.all([
      this.friendRepository.findFriends(accountId),
      this.friendRepository.findRequestsTo(accountId),
      this.friendRepository.findRequestsFrom(accountId),
    ]);
    return {
      friends: friends.map(toReturn).sort((a, b) => a.username.localeCompare(b.username)),
      received: received.map(({ sender, expires_at }) => toRequestReturn(sender!, expires_at)),
      sent: sent.map(({ receiver, expires_at }) => toRequestReturn(receiver!, expires_at)),
    };
  }

  async getFriendIds(accountId: string): Promise<string[]> {
    return await this.friendRepository.findFriendIds(accountId);
  }

  async sendRequest(senderId: string, username: string): Promise<{ receiverId: string; accepted: boolean }> {
    const receiver = await this.accountRepository.findOneByUsername(username);
    if (!receiver) throw this.noSuchPlayer();
    const receiverId = receiver.id;
    if (receiverId === senderId) throw new NotValid('Cannot befriend yourself', 'FRIEND005');

    const { friendRepository } = this;
    const accepted = await sequelize.transaction(async (transaction) => {
      // Otherwise requests at the same moment could go over the maximum, or cross each other
      if (!(await friendRepository.lockAccounts([senderId, receiverId], transaction))) throw this.noSuchPlayer();
      if (await friendRepository.areFriends(senderId, receiverId, transaction)) {
        throw new ExistData('Already friends', 'FRIEND001');
      }
      if (await friendRepository.deleteRequest(receiverId, senderId, transaction)) {
        await friendRepository.createFriendship(senderId, receiverId, transaction);
        return true;
      }
      if (await friendRepository.hasRequest(senderId, receiverId, transaction)) {
        throw new ExistData('Already requested', 'FRIEND002');
      }
      if ((await friendRepository.countRequestsTo(receiverId, transaction)) >= MAX_RECEIVED) {
        throw new ExistData('The player has too many requests', 'FRIEND003');
      }
      // An earlier one from the same sender may still be among these
      await friendRepository.deleteExpiredRequestsTo(receiverId, transaction);
      const expiresAt = new Date(Date.now() + REQUEST_TIME);
      await friendRepository.createRequest(senderId, receiverId, expiresAt, transaction);
      return false;
    });
    return { receiverId, accepted };
  }

  async acceptRequest(receiverId: string, senderId: string): Promise<void> {
    await sequelize.transaction(async (transaction) => {
      await this.friendRepository.lockAccounts([senderId, receiverId], transaction);
      if (!(await this.friendRepository.deleteRequest(senderId, receiverId, transaction))) throw this.requestGone();
      await this.friendRepository.createFriendship(senderId, receiverId, transaction);
    });
  }

  async declineRequest(receiverId: string, senderId: string): Promise<void> {
    if (!(await this.friendRepository.deleteRequest(senderId, receiverId))) throw this.requestGone();
  }

  async removeFriend(accountId: string, friendId: string): Promise<void> {
    if (!(await this.friendRepository.deleteFriendship(accountId, friendId))) {
      throw new DataNotFound('Not friends', 'FRIEND008');
    }
  }

  private noSuchPlayer(): DataNotFound {
    return new DataNotFound('Player not found', 'FRIEND006');
  }

  private requestGone(): DataNotFound {
    return new DataNotFound('Request expired or already answered', 'FRIEND004');
  }
}

function toReturn({ id, username }: Account): { id: string; username: string } {
  return { id, username: username ?? '' };
}

function toRequestReturn(account: Account, expiresAt: Date): FriendRequestReturn {
  return { ...toReturn(account), expiresAt };
}
