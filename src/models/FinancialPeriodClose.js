const { Model, DataTypes } = require('sequelize');

class FinancialPeriodClose extends Model {}

const initFinancialPeriodClose = (sequelize) => {
  FinancialPeriodClose.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      period_start: { type: DataTypes.DATEONLY, allowNull: false },
      period_end: { type: DataTypes.DATEONLY, allowNull: false },
      status: { type: DataTypes.ENUM('closed', 'reopened'), allowNull: false, defaultValue: 'closed' },
      closed_by: { type: DataTypes.INTEGER, allowNull: true },
      closed_at: { type: DataTypes.DATE, allowNull: false },
      close_note: { type: DataTypes.STRING(500), allowNull: true },
      reopened_by: { type: DataTypes.INTEGER, allowNull: true },
      reopened_at: { type: DataTypes.DATE, allowNull: true },
      reopen_reason: { type: DataTypes.STRING(500), allowNull: true },
    },
    {
      sequelize,
      tableName: 'FinancialPeriodCloses',
      indexes: [
        {
          name: 'financial_period_close_range_unique',
          unique: true,
          fields: ['period_start', 'period_end'],
        },
      ],
    }
  );
  return FinancialPeriodClose;
};

module.exports = { initFinancialPeriodClose };
