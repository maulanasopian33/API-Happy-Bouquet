'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('FundTransactions', 'transaction_date', {
      type: Sequelize.DATEONLY,
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'category', {
      type: Sequelize.STRING(100),
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'payment_method', {
      type: Sequelize.STRING(50),
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'reference_number', {
      type: Sequelize.STRING(100),
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'is_cash_movement', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
    await queryInterface.addColumn('FundTransactions', 'reversal_of_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'created_by', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'updated_by', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'edit_history', {
      type: Sequelize.JSON,
      allowNull: true,
    });

    await queryInterface.sequelize.query(`
      UPDATE FundTransactions
      SET transaction_date = DATE(createdAt)
      WHERE transaction_date IS NULL
    `);
    await queryInterface.sequelize.query(`
      UPDATE FundTransactions ft
      LEFT JOIN FundAccounts fa ON fa.id = ft.fund_account_id
      SET
        ft.category = CASE
          WHEN ft.reference_type IN ('order', 'public_order') AND fa.fund_type = 'worker_fee' THEN 'cadangan_upah'
          WHEN ft.reference_type IN ('order', 'public_order') THEN 'penjualan'
          WHEN ft.reference_type = 'profit_allocation' THEN 'alokasi_internal'
          WHEN ft.reference_type = 'cost_item' THEN 'biaya_order'
          ELSE 'lainnya'
        END,
        ft.is_cash_movement = CASE
          WHEN ft.reference_type = 'profit_allocation' THEN 0
          WHEN ft.reference_type IN ('order', 'public_order') AND fa.fund_type = 'worker_fee' THEN 0
          WHEN ft.reference_type = 'cost_item' AND ft.type = 'credit' AND fa.fund_type = 'worker_fee' THEN 0
          ELSE 1
        END
      WHERE ft.category IS NULL
    `);
    await queryInterface.changeColumn('FundTransactions', 'transaction_date', {
      type: Sequelize.DATEONLY,
      allowNull: false,
    });
    await queryInterface.addIndex('FundTransactions', ['transaction_date', 'is_cash_movement'], {
      name: 'fund_transactions_date_cash_movement_idx',
    });
    await queryInterface.addIndex('FundTransactions', ['fund_account_id', 'transaction_date'], {
      name: 'fund_transactions_account_date_idx',
    });
    await queryInterface.addIndex('FundTransactions', ['reversal_of_id'], {
      name: 'fund_transactions_reversal_of_id_unique',
      unique: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('FundTransactions', 'fund_transactions_reversal_of_id_unique');
    await queryInterface.removeIndex('FundTransactions', 'fund_transactions_account_date_idx');
    await queryInterface.removeIndex('FundTransactions', 'fund_transactions_date_cash_movement_idx');
    await queryInterface.removeColumn('FundTransactions', 'updated_by');
    await queryInterface.removeColumn('FundTransactions', 'created_by');
    await queryInterface.removeColumn('FundTransactions', 'edit_history');
    await queryInterface.removeColumn('FundTransactions', 'reversal_of_id');
    await queryInterface.removeColumn('FundTransactions', 'is_cash_movement');
    await queryInterface.removeColumn('FundTransactions', 'reference_number');
    await queryInterface.removeColumn('FundTransactions', 'payment_method');
    await queryInterface.removeColumn('FundTransactions', 'category');
    await queryInterface.removeColumn('FundTransactions', 'transaction_date');
  },
};
