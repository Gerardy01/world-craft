import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';

class Role extends Model {
  declare public id: number;
  declare public name: string;
  /** Of the names of players with this role, like #4b0082 */
  declare public color: string;
  /** Keys of config/permissions.json */
  declare public permissions: string[];
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
}

Role.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(30), allowNull: false },
    color: { type: DataTypes.STRING(7), allowNull: false, defaultValue: '#ffffff' },
    permissions: { type: DataTypes.ARRAY(DataTypes.TEXT), allowNull: false, defaultValue: [] },
  },
  { sequelize, modelName: 'Role', tableName: 'roles' }
);

export default Role;
