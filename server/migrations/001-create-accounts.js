'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('accounts', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
        primaryKey: true,
        allowNull: false,
      },
      // Null until the player has picked one
      username: { type: Sequelize.STRING(20), allowNull: true },
      // Always saved in lowercase
      email: { type: Sequelize.STRING(255), allowNull: false, unique: true },
      password: { type: Sequelize.STRING(255), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });

    // "Bob" and "bob" are the same name. Also used to look accounts up by username.
    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX accounts_username_unique ON accounts (LOWER(username));'
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable('accounts');
  },
};
