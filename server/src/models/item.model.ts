import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';

/** How many of one kind of item a player carries */
class Item extends Model {
  declare public account_id: string;
  declare public item_id: number;
  declare public count: number;
  declare public equipped: boolean;
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
}

Item.init(
  {
    account_id: { type: DataTypes.UUID, primaryKey: true },
    item_id: { type: DataTypes.INTEGER, primaryKey: true },
    count: { type: DataTypes.INTEGER, allowNull: false },
    equipped: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { sequelize, modelName: 'Item', tableName: 'items' }
);

export default Item;
