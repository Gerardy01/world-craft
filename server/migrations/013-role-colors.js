'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Of the names of players with the role, like #4b0082
    await queryInterface.addColumn('roles', 'color', {
      type: Sequelize.STRING(7),
      allowNull: false,
      defaultValue: '#ffffff',
    });
    await queryInterface.sequelize.query(`
      ALTER TABLE roles ADD CONSTRAINT roles_color_hex CHECK (color ~ '^#[0-9a-fA-F]{6}$');
      UPDATE roles
      SET color = '#4b0082', permissions = permissions || ARRAY['zoomOut', 'reachAnywhere', 'changeName'], updated_at = NOW()
      WHERE name = 'superadmin';
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE roles SET permissions = array_remove(array_remove(array_remove(permissions, 'zoomOut'), 'reachAnywhere'), 'changeName');
    `);
    await queryInterface.removeColumn('roles', 'color');
  },
};
