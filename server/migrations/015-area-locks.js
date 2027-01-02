'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Locks that cover a part of the world: [{ x, y, size, ownerId, memberIds, tiles }], see AreaLockData.
    // Not a table, as they are always read and saved along with the blocks.
    await queryInterface.addColumn('worlds', 'area_locks', {
      type: Sequelize.JSONB,
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('worlds', 'area_locks');
  },
};
