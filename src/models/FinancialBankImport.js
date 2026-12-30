const { Model, DataTypes } = require('sequelize');

class FinancialBankImport extends Model {}

const initFinancialBankImport = (sequelize) => {
  FinancialBankImport.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      fund_account_id: { type: DataTypes.INTEGER, allowNull: false },
      original_name: { type: DataTypes.STRING(255), allowNull: false },
      file_sha256: { type: DataTypes.STRING(64), allowNull: false },
      row_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      imported_by: { type: DataTypes.INTEGER, allowNull: true },
    },
    {
      sequelize,
      tableName: 'FinancialBankImports',
      indexes: [
        {
          name: 'financial_bank_import_account_hash_unique',
          unique: true,
          fields: ['fund_account_id', 'file_sha256'],
        },
      ],
    }
  );
  return FinancialBankImport;
};

module.exports = { initFinancialBankImport };
