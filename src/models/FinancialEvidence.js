const { Model, DataTypes } = require('sequelize');

class FinancialEvidence extends Model {}

const initFinancialEvidence = (sequelize) => {
  FinancialEvidence.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      fund_transaction_id: { type: DataTypes.INTEGER, allowNull: false },
      storage_key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
      original_name: { type: DataTypes.STRING(255), allowNull: false },
      mime_type: { type: DataTypes.STRING(100), allowNull: false },
      file_size: { type: DataTypes.INTEGER, allowNull: false },
      sha256: { type: DataTypes.STRING(64), allowNull: false },
      uploaded_by: { type: DataTypes.INTEGER, allowNull: true },
      deleted_at: { type: DataTypes.DATE, allowNull: true },
      deleted_by: { type: DataTypes.INTEGER, allowNull: true },
    },
    {
      sequelize,
      tableName: 'FinancialEvidence',
      indexes: [{ name: 'financial_evidence_transaction_idx', fields: ['fund_transaction_id'] }],
    }
  );
  return FinancialEvidence;
};

module.exports = { initFinancialEvidence };
