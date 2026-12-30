'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    // One code per address and purpose: anyone can ask for a password reset, and that must not
    // replace the login code that the player is waiting for
    await queryInterface.sequelize.query(`
      ALTER TABLE otp_auths
        ADD COLUMN purpose VARCHAR(20) NOT NULL DEFAULT 'login',
        DROP CONSTRAINT otp_auths_pkey,
        ADD PRIMARY KEY (send_to, purpose);
      ALTER TABLE otp_auths ALTER COLUMN purpose DROP DEFAULT;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DELETE FROM otp_auths WHERE purpose <> 'login';
      ALTER TABLE otp_auths DROP CONSTRAINT otp_auths_pkey, DROP COLUMN purpose, ADD PRIMARY KEY (send_to);
    `);
  },
};
