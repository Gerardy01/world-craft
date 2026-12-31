'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE roles SET permissions = permissions || ARRAY['clearWorld'], updated_at = NOW() WHERE name = 'superadmin';
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`UPDATE roles SET permissions = array_remove(permissions, 'clearWorld');`);
  },
};
