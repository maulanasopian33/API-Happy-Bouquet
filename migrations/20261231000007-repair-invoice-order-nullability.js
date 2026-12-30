'use strict';

module.exports = {
  async up(queryInterface) {
    const [constraints] = await queryInterface.sequelize.query(`
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'invoices'
        AND COLUMN_NAME = 'order_id'
        AND LOWER(REFERENCED_TABLE_NAME) = 'orders'
    `);
    const constraintNames = [...new Set(constraints.map((row) => row.CONSTRAINT_NAME))];

    for (const constraintName of constraintNames.slice(1)) {
      await queryInterface.removeConstraint('Invoices', constraintName);
    }

    await queryInterface.sequelize.query(
      'ALTER TABLE `Invoices` MODIFY COLUMN `order_id` INTEGER NULL'
    );
  },

  async down() {
    // Keep the nullable schema promised by migration 000006.
  },
};
