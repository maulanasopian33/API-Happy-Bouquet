const { Model, DataTypes } = require('sequelize');

class FinancialTaxProfile extends Model {}

const initFinancialTaxProfile = (sequelize) => {
  FinancialTaxProfile.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      tax_year: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      taxpayer_type: { type: DataTypes.STRING(30), allowNull: false },
      taxpayer_name: { type: DataTypes.STRING(200), allowNull: true },
      tax_id_encrypted: { type: DataTypes.TEXT, allowNull: true },
      tax_id_last4: { type: DataTypes.STRING(4), allowNull: true },
      accounting_basis: { type: DataTypes.STRING(20), allowNull: false },
      tax_regime: { type: DataTypes.STRING(100), allowNull: true },
      is_pkp: { type: DataTypes.BOOLEAN, allowNull: true },
      fiscal_start_date: { type: DataTypes.DATEONLY, allowNull: false },
      fiscal_end_date: { type: DataTypes.DATEONLY, allowNull: false },
      consultant_notes: { type: DataTypes.TEXT, allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true },
      updated_by: { type: DataTypes.INTEGER, allowNull: true },
    },
    {
      sequelize,
      tableName: 'FinancialTaxProfiles',
    }
  );
  return FinancialTaxProfile;
};

module.exports = { initFinancialTaxProfile };
