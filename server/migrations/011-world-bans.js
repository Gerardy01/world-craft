'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Players the admin put out for a while: [{ id, name, until }], `until` in ms since 1970.
    // Not a table, as there are only ever a few and they are always read along with the world.
    await queryInterface.addColumn('worlds', 'bans', {
      type: Sequelize.JSONB,
      allowNull: false,
      defaultValue: [],
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('worlds', 'bans');
  },
};
