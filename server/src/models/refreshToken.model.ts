import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';

/** A signed-in device */
class RefreshToken extends Model {
  declare public id: number;
  declare public account_id: string;
  declare public token_hash: string;
  declare public previous_token_hash: string | null;
  declare public rotated_at: Date | null;
  declare public expires_at: Date;
  declare public user_agent: string | null;
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
}

RefreshToken.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    account_id: { type: DataTypes.UUID, allowNull: false },
    token_hash: { type: DataTypes.STRING(64), allowNull: false },
    previous_token_hash: { type: DataTypes.STRING(64), allowNull: true },
    rotated_at: { type: DataTypes.DATE, allowNull: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    user_agent: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, modelName: 'RefreshToken', tableName: 'refresh_tokens' }
);

export default RefreshToken;
