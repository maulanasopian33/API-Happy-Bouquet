'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('PublicOrders');
    if (!table.reservation_expires_at) {
      await queryInterface.addColumn('PublicOrders', 'reservation_expires_at', {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }

    const indexes = await queryInterface.showIndex('PublicOrders');
    if (!indexes.some((index) => index.name === 'idx_public_orders_reservation_expiry')) {
      await queryInterface.addIndex('PublicOrders', ['status', 'reservation_expires_at'], {
        name: 'idx_public_orders_reservation_expiry',
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('PublicOrders');
    if (indexes.some((index) => index.name === 'idx_public_orders_reservation_expiry')) {
      await queryInterface.removeIndex('PublicOrders', 'idx_public_orders_reservation_expiry');
    }
    const table = await queryInterface.describeTable('PublicOrders');
    if (table.reservation_expires_at) {
      await queryInterface.removeColumn('PublicOrders', 'reservation_expires_at');
    }
  },
};
