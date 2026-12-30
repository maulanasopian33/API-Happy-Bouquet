'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('PublicOrders');
    if (!table.idempotency_key) {
      await queryInterface.addColumn('PublicOrders', 'idempotency_key', {
        type: Sequelize.STRING(64),
        allowNull: true,
      });
    }
    const indexes = await queryInterface.showIndex('PublicOrders');
    if (!indexes.some((index) => index.name === 'public_orders_idempotency_key_unique')) {
      await queryInterface.addIndex('PublicOrders', ['idempotency_key'], {
        name: 'public_orders_idempotency_key_unique',
        unique: true,
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('PublicOrders');
    if (indexes.some((index) => index.name === 'public_orders_idempotency_key_unique')) {
      await queryInterface.removeIndex('PublicOrders', 'public_orders_idempotency_key_unique');
    }
    const table = await queryInterface.describeTable('PublicOrders');
    if (table.idempotency_key) await queryInterface.removeColumn('PublicOrders', 'idempotency_key');
  },
};
