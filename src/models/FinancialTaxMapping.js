const { Model, DataTypes } = require('sequelize');

class FinancialTaxMapping extends Model {}

const initFinancialTaxMapping = (sequelize) => {
  FinancialTaxMapping.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      tax_year: { type: DataTypes.INTEGER, allowNull: false },
      operational_category: { type: DataTypes.STRING(100), allowNull: false },
      tax_code: { type: DataTypes.STRING(100), allowNull: true },
      tax_label: { type: DataTypes.STRING(150), allowNull: false },
      tax_treatment: {
        type: DataTypes.ENUM(
          'needs_review',
          'income',
          'deductible_expense',
          'nondeductible_expense',
          'asset',
          'capital',
          'loan',
          'internal',
          'excluded'
        ),
        allowNull: false,
        defaultValue: 'needs_review',
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true },
      updated_by: { type: DataTypes.INTEGER, allowNull: true },
    },
    {
      sequelize,
      tableName: 'FinancialTaxMappings',
      indexes: [
        {
          name: 'financial_tax_mapping_year_category_unique',
          unique: true,
          fields: ['tax_year', 'operational_category'],
        },
      ],
    }
  );
  return FinancialTaxMapping;
};

module.exports = { initFinancialTaxMapping };
