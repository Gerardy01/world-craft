'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // What players pay with in the shop
    await queryInterface.addColumn('accounts', 'gems', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE accounts ADD CONSTRAINT accounts_gems_check CHECK (gems >= 0);
      UPDATE roles SET permissions = permissions || ARRAY['addGems'], updated_at = NOW() WHERE name = 'superadmin';
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`UPDATE roles SET permissions = array_remove(permissions, 'addGems');`);
    // Takes the check along
    await queryInterface.removeColumn('accounts', 'gems');
  },
};
