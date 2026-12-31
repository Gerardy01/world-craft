import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';
import type Account from '@/models/account.model';

/** A request that wasn't answered yet */
class FriendRequest extends Model {
  declare public sender_id: string;
  declare public receiver_id: string;
  /** From then on it counts as gone */
  declare public expires_at: Date;
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
  /** Only if they were asked for */
  declare public readonly sender?: Account;
  declare public readonly receiver?: Account;
}

FriendRequest.init(
  {
    sender_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    receiver_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
  },
  { sequelize, modelName: 'FriendRequest', tableName: 'friend_requests' }
);

export default FriendRequest;
