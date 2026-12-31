import { Op } from 'sequelize';
import { RefreshToken } from '@/models';

export interface CreateRefreshTokenRecord {
  account_id: string;
  token_hash: string;
  expires_at: Date;
  user_agent: string | null;
}

export interface IRefreshTokenRepository {
  create(record: CreateRefreshTokenRecord): Promise<void>;
  /** Swaps a valid token for a new one. Null if there is no such token (any more). */
  rotate(tokenHash: string, newTokenHash: string, expiresAt: Date): Promise<RefreshToken | null>;
  findOneByPreviousTokenHash(tokenHash: string): Promise<RefreshToken | null>;
  remove(refreshToken: RefreshToken): Promise<void>;
  removeByTokenHash(tokenHash: string): Promise<void>;
  removeExpired(accountId: string): Promise<void>;
  /** Leaves the `keep` tokens that were created or replaced last */
  removeOldest(accountId: string, keep: number): Promise<void>;
  removeAll(accountId: string): Promise<void>;
}

export class RefreshTokenRepository implements IRefreshTokenRepository {
  async create(record: CreateRefreshTokenRecord): Promise<void> {
    await RefreshToken.create({ ...record });
  }

  async rotate(tokenHash: string, newTokenHash: string, expiresAt: Date): Promise<RefreshToken | null> {
    const now = new Date();
    // A single query, so that of two requests with the same token only one gets through
    const [, rows] = await RefreshToken.update(
      { token_hash: newTokenHash, previous_token_hash: tokenHash, rotated_at: now, expires_at: expiresAt },
      { where: { token_hash: tokenHash, expires_at: { [Op.gt]: now } }, returning: true }
    );
    return rows[0] ?? null;
  }

  async findOneByPreviousTokenHash(tokenHash: string): Promise<RefreshToken | null> {
    return await RefreshToken.findOne({
      where: { previous_token_hash: tokenHash, expires_at: { [Op.gt]: new Date() } },
    });
  }

  async remove(refreshToken: RefreshToken): Promise<void> {
    await refreshToken.destroy();
  }

  async removeByTokenHash(tokenHash: string): Promise<void> {
    await RefreshToken.destroy({
      where: { [Op.or]: [{ token_hash: tokenHash }, { previous_token_hash: tokenHash }] },
    });
  }

  async removeExpired(accountId: string): Promise<void> {
    await RefreshToken.destroy({ where: { account_id: accountId, expires_at: { [Op.lte]: new Date() } } });
  }

  async removeOldest(accountId: string, keep: number): Promise<void> {
    const oldest = await RefreshToken.findAll({
      attributes: ['id'],
      where: { account_id: accountId },
      // Every token is valid for the same time, so the oldest expires first
      order: [
        ['expires_at', 'DESC'],
        ['id', 'DESC'],
      ],
      offset: keep,
    });
    if (oldest.length > 0) await RefreshToken.destroy({ where: { id: oldest.map(({ id }) => id) } });
  }

  async removeAll(accountId: string): Promise<void> {
    await RefreshToken.destroy({ where: { account_id: accountId } });
  }
}
