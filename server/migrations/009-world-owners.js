'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Who locked the world. Null for a world without an owner, where everyone can build.
    await queryInterface.addColumn('worlds', 'admin_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'accounts', key: 'id' },
      onDelete: 'SET NULL',
    });
    // Ids of the accounts that the admin lets build too. An array can't have a foreign key.
    await queryInterface.addColumn('worlds', 'sub_admin_ids', {
      type: Sequelize.ARRAY(Sequelize.UUID),
      allowNull: false,
      defaultValue: [],
    });
    // For finding the worlds of an account, also when that is deleted
    await queryInterface.addIndex('worlds', ['admin_id']);
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('worlds', 'sub_admin_ids');
    await queryInterface.removeColumn('worlds', 'admin_id');
  },
};
