'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('roles', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      name: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      // Keys of src/config/permissions.json
      permissions: { type: Sequelize.ARRAY(Sequelize.TEXT), allowNull: false, defaultValue: [] },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    // Null for normal players
    await queryInterface.addColumn('accounts', 'role_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'roles', key: 'id' },
      onDelete: 'SET NULL',
    });
    await queryInterface.sequelize.query(`
      INSERT INTO roles (name, permissions)
      VALUES ('superadmin', ARRAY['addItem', 'moveAnywhere', 'invisible', 'buildAnywhere', 'oneHit']);
    `);
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('accounts', 'role_id');
    await queryInterface.dropTable('roles');
  },
};
