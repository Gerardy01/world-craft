'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    // Items are saved every few seconds by "insert or update", which would use up a number of
    // the `id` sequence each time. The account and item together already identify a row.
    await queryInterface.sequelize.query(`
      ALTER TABLE items
        DROP COLUMN id,
        DROP CONSTRAINT items_account_item_unique,
        ADD PRIMARY KEY (account_id, item_id);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE items DROP CONSTRAINT items_pkey;
      ALTER TABLE items
        ADD COLUMN id SERIAL PRIMARY KEY,
        ADD CONSTRAINT items_account_item_unique UNIQUE (account_id, item_id);
    `);
  },
};
