import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';

class Account extends Model {
  declare public id: string;
  /** Null until the player has picked one */
  declare public username: string | null;
  declare public email: string;
  declare public password: string;
  /** Null for normal players */
  declare public role_id: number | null;
  /** What the player pays with in the shop */
  declare public gems: number;
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
}

Account.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    username: { type: DataTypes.STRING(20), allowNull: true },
    email: { type: DataTypes.STRING(255), allowNull: false },
    password: { type: DataTypes.STRING(255), allowNull: false },
    role_id: { type: DataTypes.INTEGER, allowNull: true },
    gems: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  { sequelize, modelName: 'Account', tableName: 'accounts' }
);

export default Account;
