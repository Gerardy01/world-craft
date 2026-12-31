import { getBlock } from '../blocks/blocks';
import { EQUIPMENT_DATA, type EquipmentData } from './equipmentData';
import { BASE_STATS, type PlayerStats } from './stats';

export const ALL_EQUIPMENT: readonly EquipmentData[] = Object.values(EQUIPMENT_DATA);

const equipmentById = new Map(ALL_EQUIPMENT.map((equipment) => [equipment.id, equipment]));
if (equipmentById.size < ALL_EQUIPMENT.length || ALL_EQUIPMENT.some(({ id }) => getBlock(id))) {
  throw new Error('Every item needs an id of its own');
}

/** Returns undefined for items that can't be equipped, like blocks. */
export function getEquipment(itemId: number): EquipmentData | undefined {
  return equipmentById.get(itemId);
}

export function getItemName(itemId: number): string {
  return (getEquipment(itemId) ?? getBlock(itemId))?.name ?? `item ${itemId}`;
}

/** The stats of a player with these items equipped. */
export function getStats(equipped: readonly number[]): PlayerStats {
  const stats = { ...BASE_STATS };
  for (const itemId of equipped) {
    const { bonus = {} } = getEquipment(itemId) ?? {};
    for (const [name, amount] of Object.entries(bonus)) stats[name as keyof PlayerStats] += amount;
  }
  return stats;
}
