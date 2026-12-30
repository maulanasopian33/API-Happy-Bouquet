'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const exists = tables.some((table) => {
      const name = typeof table === 'string' ? table : table.tableName || table.name;
      return String(name).replace(/`/g, '').split('.').pop().toLowerCase() === 'publicorders';
    });
    if (exists) return;

    await queryInterface.createTable('PublicOrders', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true, allowNull: false },
      order_number: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      customer_name: { type: Sequelize.STRING(255), allowNull: false },
      customer_phone: { type: Sequelize.STRING(30), allowNull: false },
      delivery_address: { type: Sequelize.TEXT, allowNull: true },
      delivery_date: { type: Sequelize.DATEONLY, allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      items: { type: Sequelize.JSON, allowNull: false },
      total_price: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      payment_type: {
        type: Sequelize.ENUM('dp', 'full'),
        allowNull: false,
        defaultValue: 'dp',
      },
      channel: {
        type: Sequelize.ENUM('Web', 'WhatsApp', 'Shopee', 'TikTok'),
        allowNull: false,
        defaultValue: 'Web',
      },
      status: {
        type: Sequelize.ENUM('pending_payment', 'confirmed', 'in_production', 'completed', 'cancelled'),
        allowNull: false,
        defaultValue: 'pending_payment',
      },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
  },

  async down() {
    // Keep order history intact when rolling back application code.
  },
};
