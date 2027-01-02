'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Gems lying around in the world: [{ id, value, x, y }]
    await queryInterface.addColumn('worlds', 'dropped_gems', {
      type: Sequelize.JSONB,
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('worlds', 'dropped_gems');
  },
};
