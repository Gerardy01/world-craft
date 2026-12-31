'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const account = () => ({
      type: Sequelize.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'accounts', key: 'id' },
      onDelete: 'CASCADE',
    });
    const timestamps = () => ({
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });

    // Only the ones still waiting for an answer: accepting or declining removes the row.
    // Past `expires_at` a row counts as gone, and is removed later.
    await queryInterface.createTable('friend_requests', {
      sender_id: account(),
      receiver_id: account(),
      expires_at: { type: Sequelize.DATE, allowNull: false },
      ...timestamps(),
    });
    // For the requests someone got. The primary key serves those they sent.
    await queryInterface.addIndex('friend_requests', ['receiver_id', 'expires_at']);

    // One row for both friends, the lowest id first, so that a pair can't be in here twice
    await queryInterface.createTable('friendships', {
      account_a_id: account(),
      account_b_id: account(),
      ...timestamps(),
    });
    await queryInterface.addIndex('friendships', ['account_b_id']);

    await queryInterface.sequelize.query(`
      ALTER TABLE friend_requests ADD CONSTRAINT friend_requests_not_self CHECK (sender_id <> receiver_id);
      ALTER TABLE friendships ADD CONSTRAINT friendships_ordered CHECK (account_a_id < account_b_id);
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('friendships');
    await queryInterface.dropTable('friend_requests');
  },
};
