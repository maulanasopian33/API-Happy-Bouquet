'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'ALTER TABLE `Invoices` MODIFY COLUMN `order_id` INTEGER NULL'
    );
    await queryInterface.addColumn('Invoices', 'public_order_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      unique: true,
      references: { model: 'PublicOrders', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
    await queryInterface.addColumn('Invoices', 'payment_status', {
      type: Sequelize.STRING(20),
      allowNull: false,
      defaultValue: 'paid',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('Invoices', { public_order_id: { [Sequelize.Op.ne]: null } });
    await queryInterface.removeColumn('Invoices', 'payment_status');
    await queryInterface.removeColumn('Invoices', 'public_order_id');
    await queryInterface.sequelize.query(
      'ALTER TABLE `Invoices` MODIFY COLUMN `order_id` INTEGER NOT NULL'
    );
  },
};
