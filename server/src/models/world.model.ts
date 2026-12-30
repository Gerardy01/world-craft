import { DataTypes, Model } from 'sequelize';
import type { DroppedItem } from '@/game/world/DroppedItems';
import sequelize from '@/config/database';

class World extends Model {
  declare public id: number;
  declare public name: string;
  declare public width: number;
  declare public height: number;
  declare public spawn_x: number;
  declare public spawn_y: number;
  declare public blocks: number[];
  declare public walls: number[];
  declare public dropped_items: DroppedItem[];
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
}

World.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(24), allowNull: false },
    width: { type: DataTypes.INTEGER, allowNull: false },
    height: { type: DataTypes.INTEGER, allowNull: false },
    spawn_x: { type: DataTypes.INTEGER, allowNull: false },
    spawn_y: { type: DataTypes.INTEGER, allowNull: false },
    blocks: { type: DataTypes.ARRAY(DataTypes.SMALLINT), allowNull: false },
    walls: { type: DataTypes.ARRAY(DataTypes.SMALLINT), allowNull: false },
    dropped_items: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  },
  { sequelize, modelName: 'World', tableName: 'worlds' }
);

export default World;
