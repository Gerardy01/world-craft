'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // What players carry: one row per kind of item
    await queryInterface.createTable('items', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true, allowNull: false },
      account_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'accounts', key: 'id' },
        onDelete: 'CASCADE',
      },
      // Kind of item. Items are blocks for now, so this is a block id.
      item_id: { type: Sequelize.INTEGER, allowNull: false },
      count: { type: Sequelize.INTEGER, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });

    // Its index also serves finding all items of an account
    await queryInterface.sequelize.query(`
      ALTER TABLE items
        ADD CONSTRAINT items_account_item_unique UNIQUE (account_id, item_id),
        ADD CONSTRAINT items_count_positive CHECK (count > 0);
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('items');
  },
};
