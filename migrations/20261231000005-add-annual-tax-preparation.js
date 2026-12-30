'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('FinancialTaxProfiles', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      tax_year: { type: Sequelize.INTEGER, allowNull: false, unique: true },
      taxpayer_type: { type: Sequelize.STRING(30), allowNull: false },
      taxpayer_name: { type: Sequelize.STRING(200), allowNull: true },
      tax_id_encrypted: { type: Sequelize.TEXT, allowNull: true },
      tax_id_last4: { type: Sequelize.STRING(4), allowNull: true },
      accounting_basis: { type: Sequelize.STRING(20), allowNull: false },
      tax_regime: { type: Sequelize.STRING(100), allowNull: true },
      is_pkp: { type: Sequelize.BOOLEAN, allowNull: true },
      fiscal_start_date: { type: Sequelize.DATEONLY, allowNull: false },
      fiscal_end_date: { type: Sequelize.DATEONLY, allowNull: false },
      consultant_notes: { type: Sequelize.TEXT, allowNull: true },
      created_by: { type: Sequelize.INTEGER, allowNull: true },
      updated_by: { type: Sequelize.INTEGER, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable('FinancialTaxMappings', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      tax_year: { type: Sequelize.INTEGER, allowNull: false },
      operational_category: { type: Sequelize.STRING(100), allowNull: false },
      tax_code: { type: Sequelize.STRING(100), allowNull: true },
      tax_label: { type: Sequelize.STRING(150), allowNull: false },
      tax_treatment: {
        type: Sequelize.ENUM(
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
      notes: { type: Sequelize.TEXT, allowNull: true },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_by: { type: Sequelize.INTEGER, allowNull: true },
      updated_by: { type: Sequelize.INTEGER, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint('FinancialTaxMappings', {
      fields: ['tax_year', 'operational_category'],
      type: 'unique',
      name: 'financial_tax_mapping_year_category_unique',
    });

    await queryInterface.createTable('FinancialEvidence', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      fund_transaction_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'FundTransactions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      storage_key: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      original_name: { type: Sequelize.STRING(255), allowNull: false },
      mime_type: { type: Sequelize.STRING(100), allowNull: false },
      file_size: { type: Sequelize.INTEGER, allowNull: false },
      sha256: { type: Sequelize.STRING(64), allowNull: false },
      uploaded_by: { type: Sequelize.INTEGER, allowNull: true },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
      deleted_by: { type: Sequelize.INTEGER, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('FinancialEvidence', ['fund_transaction_id'], {
      name: 'financial_evidence_transaction_idx',
    });

    await queryInterface.createTable('FinancialBankImports', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      fund_account_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'FundAccounts', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      original_name: { type: Sequelize.STRING(255), allowNull: false },
      file_sha256: { type: Sequelize.STRING(64), allowNull: false },
      row_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      imported_by: { type: Sequelize.INTEGER, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint('FinancialBankImports', {
      fields: ['fund_account_id', 'file_sha256'],
      type: 'unique',
      name: 'financial_bank_import_account_hash_unique',
    });

    await queryInterface.createTable('FinancialBankStatementLines', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      import_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'FinancialBankImports', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      row_number: { type: Sequelize.INTEGER, allowNull: false },
      transaction_date: { type: Sequelize.DATEONLY, allowNull: false },
      description: { type: Sequelize.STRING(1000), allowNull: false },
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      type: { type: Sequelize.ENUM('credit', 'debit'), allowNull: false },
      reference_number: { type: Sequelize.STRING(100), allowNull: true },
      fingerprint: { type: Sequelize.STRING(64), allowNull: false },
      status: {
        type: Sequelize.ENUM('unmatched', 'matched', 'duplicate'),
        allowNull: false,
        defaultValue: 'unmatched',
      },
      matched_transaction_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        unique: true,
        references: { model: 'FundTransactions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      matched_by: { type: Sequelize.INTEGER, allowNull: true },
      matched_at: { type: Sequelize.DATE, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint('FinancialBankStatementLines', {
      fields: ['import_id', 'row_number'],
      type: 'unique',
      name: 'financial_bank_line_import_row_unique',
    });
    await queryInterface.addIndex('FinancialBankStatementLines', ['fingerprint'], {
      name: 'financial_bank_line_fingerprint_idx',
    });

    await queryInterface.createTable('FinancialPeriodCloses', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      period_start: { type: Sequelize.DATEONLY, allowNull: false },
      period_end: { type: Sequelize.DATEONLY, allowNull: false },
      status: { type: Sequelize.ENUM('closed', 'reopened'), allowNull: false, defaultValue: 'closed' },
      closed_by: { type: Sequelize.INTEGER, allowNull: true },
      closed_at: { type: Sequelize.DATE, allowNull: false },
      close_note: { type: Sequelize.STRING(500), allowNull: true },
      reopened_by: { type: Sequelize.INTEGER, allowNull: true },
      reopened_at: { type: Sequelize.DATE, allowNull: true },
      reopen_reason: { type: Sequelize.STRING(500), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint('FinancialPeriodCloses', {
      fields: ['period_start', 'period_end'],
      type: 'unique',
      name: 'financial_period_close_range_unique',
    });

    await queryInterface.addColumn('FundTransactions', 'tax_mapping_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'FinancialTaxMappings', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
    await queryInterface.addColumn('FundTransactions', 'tax_code', {
      type: Sequelize.STRING(100),
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'tax_label', {
      type: Sequelize.STRING(150),
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'tax_treatment', {
      type: Sequelize.ENUM(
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
    });
    await queryInterface.addColumn('FundTransactions', 'tax_review_status', {
      type: Sequelize.ENUM('needs_review', 'reviewed'),
      allowNull: false,
      defaultValue: 'needs_review',
    });
    await queryInterface.addColumn('FundTransactions', 'tax_review_note', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
    await queryInterface.addColumn('FundTransactions', 'tax_classification_history', {
      type: Sequelize.JSON,
      allowNull: true,
    });
    await queryInterface.addIndex('FundTransactions', ['tax_review_status', 'transaction_date'], {
      name: 'fund_transactions_tax_review_idx',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('FundTransactions', 'fund_transactions_tax_review_idx');
    await queryInterface.removeColumn('FundTransactions', 'tax_classification_history');
    await queryInterface.removeColumn('FundTransactions', 'tax_review_note');
    await queryInterface.removeColumn('FundTransactions', 'tax_review_status');
    await queryInterface.removeColumn('FundTransactions', 'tax_treatment');
    await queryInterface.removeColumn('FundTransactions', 'tax_label');
    await queryInterface.removeColumn('FundTransactions', 'tax_code');
    await queryInterface.removeColumn('FundTransactions', 'tax_mapping_id');
    await queryInterface.dropTable('FinancialPeriodCloses');
    await queryInterface.dropTable('FinancialBankStatementLines');
    await queryInterface.dropTable('FinancialBankImports');
    await queryInterface.dropTable('FinancialEvidence');
    await queryInterface.dropTable('FinancialTaxMappings');
    await queryInterface.dropTable('FinancialTaxProfiles');
  },
};
