import { Op, type Transaction } from 'sequelize';
import { Account, FriendRequest, Friendship } from '@/models';

const NAME = ['id', 'username'];

export interface IFriendRepository {
  /** Makes everything else about these two wait until the transaction is over. False if one doesn't exist. */
  lockAccounts(ids: [string, string], transaction: Transaction): Promise<boolean>;
  areFriends(id: string, otherId: string, transaction: Transaction): Promise<boolean>;
  findFriends(accountId: string): Promise<Account[]>;
  findFriendIds(accountId: string): Promise<string[]>;
  createFriendship(id: string, otherId: string, transaction: Transaction): Promise<void>;
  /** Returns whether they were friends */
  deleteFriendship(id: string, otherId: string): Promise<boolean>;
  /** Requests to or from an account that haven't expired, newest first. Includes the name of the other. */
  findRequestsTo(receiverId: string): Promise<FriendRequest[]>;
  findRequestsFrom(senderId: string): Promise<FriendRequest[]>;
  hasRequest(senderId: string, receiverId: string, transaction: Transaction): Promise<boolean>;
  countRequestsTo(receiverId: string, transaction: Transaction): Promise<number>;
  createRequest(senderId: string, receiverId: string, expiresAt: Date, transaction: Transaction): Promise<void>;
  /** Returns whether there was one that hadn't expired */
  deleteRequest(senderId: string, receiverId: string, transaction?: Transaction): Promise<boolean>;
  deleteExpiredRequestsTo(receiverId: string, transaction: Transaction): Promise<void>;
}

export class FriendRepository implements IFriendRepository {
  async lockAccounts(ids: [string, string], transaction: Transaction): Promise<boolean> {
    // Always in the same order, so that two of these can't wait for each other
    const accounts = await Account.findAll({
      where: { id: ids },
      attributes: ['id'],
      order: [['id', 'ASC']],
      lock: transaction.LOCK.NO_KEY_UPDATE,
      transaction,
    });
    return accounts.length === 2;
  }

  async areFriends(id: string, otherId: string, transaction: Transaction): Promise<boolean> {
    return (await Friendship.count({ where: toPair(id, otherId), transaction })) > 0;
  }

  async findFriends(accountId: string): Promise<Account[]> {
    const friendships = await Friendship.findAll({
      where: { [Op.or]: [{ account_a_id: accountId }, { account_b_id: accountId }] },
      include: [
        { model: Account, as: 'account_a', attributes: NAME },
        { model: Account, as: 'account_b', attributes: NAME },
      ],
    });
    return friendships.map((pair) => (pair.account_a_id === accountId ? pair.account_b! : pair.account_a!));
  }

  async findFriendIds(accountId: string): Promise<string[]> {
    const friendships = await Friendship.findAll({
      where: { [Op.or]: [{ account_a_id: accountId }, { account_b_id: accountId }] },
    });
    return friendships.map((pair) => (pair.account_a_id === accountId ? pair.account_b_id : pair.account_a_id));
  }

  async createFriendship(id: string, otherId: string, transaction: Transaction): Promise<void> {
    await Friendship.create(toPair(id, otherId), { transaction });
  }

  async deleteFriendship(id: string, otherId: string): Promise<boolean> {
    return (await Friendship.destroy({ where: toPair(id, otherId) })) > 0;
  }

  async findRequestsTo(receiverId: string): Promise<FriendRequest[]> {
    return await FriendRequest.findAll({
      where: { receiver_id: receiverId, expires_at: { [Op.gt]: new Date() } },
      include: { model: Account, as: 'sender', attributes: NAME },
      order: [['expires_at', 'DESC']],
    });
  }

  async findRequestsFrom(senderId: string): Promise<FriendRequest[]> {
    return await FriendRequest.findAll({
      where: { sender_id: senderId, expires_at: { [Op.gt]: new Date() } },
      include: { model: Account, as: 'receiver', attributes: NAME },
      order: [['expires_at', 'DESC']],
    });
  }

  async hasRequest(senderId: string, receiverId: string, transaction: Transaction): Promise<boolean> {
    const where = { sender_id: senderId, receiver_id: receiverId, expires_at: { [Op.gt]: new Date() } };
    return (await FriendRequest.count({ where, transaction })) > 0;
  }

  async countRequestsTo(receiverId: string, transaction: Transaction): Promise<number> {
    const where = { receiver_id: receiverId, expires_at: { [Op.gt]: new Date() } };
    return await FriendRequest.count({ where, transaction });
  }

  async createRequest(
    senderId: string,
    receiverId: string,
    expiresAt: Date,
    transaction: Transaction
  ): Promise<void> {
    await FriendRequest.create(
      { sender_id: senderId, receiver_id: receiverId, expires_at: expiresAt },
      { transaction }
    );
  }

  async deleteRequest(senderId: string, receiverId: string, transaction?: Transaction): Promise<boolean> {
    const where = { sender_id: senderId, receiver_id: receiverId, expires_at: { [Op.gt]: new Date() } };
    return (await FriendRequest.destroy({ where, transaction })) > 0;
  }

  async deleteExpiredRequestsTo(receiverId: string, transaction: Transaction): Promise<void> {
    await FriendRequest.destroy({
      where: { receiver_id: receiverId, expires_at: { [Op.lte]: new Date() } },
      transaction,
    });
  }
}

/** Ids are in lowercase, so this is the same order as the database has them in */
function toPair(id: string, otherId: string): { account_a_id: string; account_b_id: string } {
  const [first, second] = [id, otherId].sort();
  return { account_a_id: first, account_b_id: second };
}
