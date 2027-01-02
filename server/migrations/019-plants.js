'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // When the trees in the world were planted: [{ x, y, plantedAt }]
    await queryInterface.addColumn('worlds', 'plants', {
      type: Sequelize.JSONB,
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('worlds', 'plants');
  },
};
