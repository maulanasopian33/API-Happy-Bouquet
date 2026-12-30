const { Model, DataTypes } = require('sequelize');

class FinancialBankStatementLine extends Model {}

const initFinancialBankStatementLine = (sequelize) => {
  FinancialBankStatementLine.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      import_id: { type: DataTypes.INTEGER, allowNull: false },
      row_number: { type: DataTypes.INTEGER, allowNull: false },
      transaction_date: { type: DataTypes.DATEONLY, allowNull: false },
      description: { type: DataTypes.STRING(1000), allowNull: false },
      amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      type: { type: DataTypes.ENUM('credit', 'debit'), allowNull: false },
      reference_number: { type: DataTypes.STRING(100), allowNull: true },
      fingerprint: { type: DataTypes.STRING(64), allowNull: false },
      status: {
        type: DataTypes.ENUM('unmatched', 'matched', 'duplicate'),
        allowNull: false,
        defaultValue: 'unmatched',
      },
      matched_transaction_id: { type: DataTypes.INTEGER, allowNull: true, unique: true },
      matched_by: { type: DataTypes.INTEGER, allowNull: true },
      matched_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'FinancialBankStatementLines',
      indexes: [
        { name: 'financial_bank_line_import_row_unique', unique: true, fields: ['import_id', 'row_number'] },
        { name: 'financial_bank_line_fingerprint_idx', fields: ['fingerprint'] },
      ],
    }
  );
  return FinancialBankStatementLine;
};

module.exports = { initFinancialBankStatementLine };
