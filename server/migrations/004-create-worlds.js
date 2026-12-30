'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('worlds', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true, allowNull: false },
      // `unique` also makes the index that looking worlds up by name uses
      name: { type: Sequelize.STRING(24), allowNull: false, unique: true },
      // In tiles
      width: { type: Sequelize.INTEGER, allowNull: false },
      height: { type: Sequelize.INTEGER, allowNull: false },
      // Tile holding the main door
      spawn_x: { type: Sequelize.INTEGER, allowNull: false },
      spawn_y: { type: Sequelize.INTEGER, allowNull: false },
      // Block id per tile, row by row from the top left. 0 is air.
      blocks: { type: Sequelize.ARRAY(Sequelize.SMALLINT), allowNull: false },
      walls: { type: Sequelize.ARRAY(Sequelize.SMALLINT), allowNull: false },
      // Array of { id, itemId, count, x, y }
      dropped_items: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });

    await queryInterface.sequelize.query(`
      ALTER TABLE worlds
        ADD CONSTRAINT worlds_name_format CHECK (name ~ '^[A-Z0-9]+$'),
        ADD CONSTRAINT worlds_blocks_size CHECK (CARDINALITY(blocks) = width * height),
        ADD CONSTRAINT worlds_walls_size CHECK (CARDINALITY(walls) = width * height);
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('worlds');
  },
};
