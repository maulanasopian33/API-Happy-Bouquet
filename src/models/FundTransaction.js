const { Model, DataTypes } = require('sequelize');

class FundTransaction extends Model {}

const initFundTransaction = (sequelize) => {
  FundTransaction.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      fund_account_id: { type: DataTypes.INTEGER, allowNull: false },
      amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      type: { type: DataTypes.ENUM('credit', 'debit'), allowNull: false },
      reference_type: {
        type: DataTypes.ENUM('order', 'cost_item', 'profit_allocation', 'manual', 'public_order'),
        allowNull: false,
      },
      reference_id: { type: DataTypes.INTEGER, allowNull: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      transaction_date: { type: DataTypes.DATEONLY, allowNull: false, defaultValue: DataTypes.NOW },
      category: { type: DataTypes.STRING(100), allowNull: true },
      payment_method: { type: DataTypes.STRING(50), allowNull: true },
      reference_number: { type: DataTypes.STRING(100), allowNull: true },
      is_cash_movement: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      reversal_of_id: { type: DataTypes.INTEGER, allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true },
      updated_by: { type: DataTypes.INTEGER, allowNull: true },
      edit_history: { type: DataTypes.JSON, allowNull: true },
    },
    {
      sequelize,
      tableName: 'FundTransactions',
      indexes: [
        { name: 'fund_transactions_date_cash_movement_idx', fields: ['transaction_date', 'is_cash_movement'] },
        { name: 'fund_transactions_account_date_idx', fields: ['fund_account_id', 'transaction_date'] },
        { name: 'fund_transactions_reversal_of_id_unique', fields: ['reversal_of_id'], unique: true },
      ],
    }
  );
  return FundTransaction;
};

module.exports = { initFundTransaction };
module.exports.default = FundTransaction;
