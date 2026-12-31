import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';
import type Account from '@/models/account.model';

/** Two friends, the one with the lowest id first */
class Friendship extends Model {
  declare public account_a_id: string;
  declare public account_b_id: string;
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
  /** Only if they were asked for */
  declare public readonly account_a?: Account;
  declare public readonly account_b?: Account;
}

Friendship.init(
  {
    account_a_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    account_b_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
  },
  { sequelize, modelName: 'Friendship', tableName: 'friendships' }
);

export default Friendship;
