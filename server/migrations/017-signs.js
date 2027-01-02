'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // What is written on signs: [{ x, y, text }]
    await queryInterface.addColumn('worlds', 'signs', {
      type: Sequelize.JSONB,
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('worlds', 'signs');
  },
};
