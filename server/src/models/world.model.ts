import { DataTypes, Model } from 'sequelize';
import type { DroppedGem } from '@/game/gems/DroppedGems';
import type { Plant, SignText } from '@/game/protocol';
import type { DroppedItem } from '@/game/world/DroppedItems';
import type Account from '@/models/account.model';
import type { Ban } from '@/realtime/WorldOwnership';
import sequelize from '@/config/database';

/** An AreaLock as it is saved: with accounts instead of their names */
export interface AreaLockData {
  x: number;
  y: number;
  size: number;
  ownerId: string;
  memberIds: string[];
  tiles: number[];
}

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
  declare public dropped_gems: DroppedGem[];
  declare public signs: SignText[];
  declare public plants: Plant[];
  /** Who locked the world, if anyone */
  declare public admin_id: string | null;
  /** Accounts that may build there too */
  declare public sub_admin_ids: string[];
  /** Accounts that can't enter for now */
  declare public bans: Ban[];
  declare public area_locks: AreaLockData[];
  /** Only if it was asked for */
  declare public readonly admin?: Account | null;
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
    dropped_gems: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    signs: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    plants: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    admin_id: { type: DataTypes.UUID, allowNull: true },
    sub_admin_ids: { type: DataTypes.ARRAY(DataTypes.UUID), allowNull: false, defaultValue: [] },
    bans: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    area_locks: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  },
  { sequelize, modelName: 'World', tableName: 'worlds' }
);

export default World;
