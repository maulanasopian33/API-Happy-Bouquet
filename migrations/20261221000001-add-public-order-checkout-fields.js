'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('PublicOrders');
    const columns = {
      request_fingerprint: { type: Sequelize.STRING(64), allowNull: true },
      delivery_slot: { type: Sequelize.STRING(100), allowNull: true },
      shipping_option_id: { type: Sequelize.INTEGER, allowNull: true },
      shipping_option_name: { type: Sequelize.STRING(255), allowNull: true },
      subtotal_price: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      shipping_cost: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      payment_method_id: { type: Sequelize.STRING(100), allowNull: true },
      payment_method_name: { type: Sequelize.STRING(255), allowNull: true },
      payment_rate: { type: Sequelize.DECIMAL(5, 4), allowNull: false, defaultValue: 1 },
      amount_due_now: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      remaining_amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      paid_amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      payment_status: {
        type: Sequelize.ENUM('unpaid', 'partial', 'paid'),
        allowNull: false,
        defaultValue: 'unpaid',
      },
    };

    for (const [name, definition] of Object.entries(columns)) {
      if (!table[name]) await queryInterface.addColumn('PublicOrders', name, definition);
    }

    await queryInterface.sequelize.query(
      'UPDATE `PublicOrders` SET `subtotal_price` = `total_price` WHERE `subtotal_price` = 0'
    );
    await queryInterface.sequelize.query(
      "UPDATE `PublicOrders` SET `paid_amount` = `total_price`, `amount_due_now` = `total_price`, `remaining_amount` = 0, `payment_rate` = 1, `payment_status` = 'paid' WHERE `status` IN ('confirmed', 'in_production', 'completed')"
    );
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('PublicOrders');
    const columns = [
      'remaining_amount',
      'payment_status',
      'paid_amount',
      'amount_due_now',
      'payment_rate',
      'payment_method_name',
      'payment_method_id',
      'shipping_cost',
      'subtotal_price',
      'shipping_option_name',
      'shipping_option_id',
      'delivery_slot',
      'request_fingerprint',
    ];
    for (const name of columns) {
      if (table[name]) await queryInterface.removeColumn('PublicOrders', name);
    }
  },
};
