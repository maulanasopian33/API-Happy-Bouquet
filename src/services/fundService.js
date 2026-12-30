const db = require('../models');
const logger = require('../utils/logger');
const { Op, QueryTypes } = require('sequelize');

const FundAccount = db.FundAccount;
const FundTransaction = db.FundTransaction;

const assertPeriodOpen = async (date, transaction) => {
  const closedPeriod = await db.FinancialPeriodClose.findOne({
    where: {
      status: 'closed',
      period_start: { [Op.lte]: date },
      period_end: { [Op.gte]: date },
    },
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
  });
  if (closedPeriod) {
    throw new Error(`Periode ${closedPeriod.period_start} s.d. ${closedPeriod.period_end} sudah ditutup`);
  }
};

const getTaxClassification = async (transactionDate, category, transaction) => {
  const mapping = await db.FinancialTaxMapping.findOne({
    where: {
      tax_year: Number(String(transactionDate).slice(0, 4)),
      operational_category: category || 'lainnya',
      is_active: true,
    },
    transaction,
  });
  return mapping
    ? {
      tax_mapping_id: mapping.id,
      tax_code: mapping.tax_code,
      tax_label: mapping.tax_label,
      tax_treatment: mapping.tax_treatment,
      tax_review_status: mapping.tax_treatment === 'needs_review' ? 'needs_review' : 'reviewed',
    }
    : {
      tax_mapping_id: null,
      tax_code: null,
      tax_label: null,
      tax_treatment: 'needs_review',
      tax_review_status: 'needs_review',
    };
};

const getBusinessDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
};

const classifyTransaction = (fundType, type, referenceType) => {
  if (referenceType === 'profit_allocation') {
    return { category: 'alokasi_internal', is_cash_movement: false };
  }
  if (
    (referenceType === 'order' || referenceType === 'public_order')
    && fundType === 'worker_fee'
  ) {
    return { category: 'cadangan_upah', is_cash_movement: false };
  }
  if (referenceType === 'order' || referenceType === 'public_order') {
    return {
      category: type === 'credit' ? 'penjualan' : 'pengembalian',
      is_cash_movement: true,
    };
  }
  if (referenceType === 'cost_item' && type === 'credit' && fundType === 'worker_fee') {
    return { category: 'cadangan_upah', is_cash_movement: false };
  }
  if (referenceType === 'cost_item') {
    return { category: type === 'debit' ? 'biaya_order' : 'lainnya', is_cash_movement: type === 'debit' };
  }
  return {
    category: type === 'credit' ? 'pemasukan' : 'pengeluaran',
    is_cash_movement: referenceType !== 'profit_allocation',
  };
};

const createFundTransaction = (fund, amount, type, referenceType, referenceId, description, t) => {
  const classification = classifyTransaction(fund.fund_type, type, referenceType);
  const transactionDate = getBusinessDate();
  return Promise.all([
    assertPeriodOpen(transactionDate, t),
    getTaxClassification(transactionDate, classification.category, t),
  ]).then(([, taxClassification]) => FundTransaction.create({
    fund_account_id: fund.id,
    amount,
    type,
    reference_type: referenceType,
    reference_id: referenceId,
    description,
    transaction_date: transactionDate,
    ...classification,
    ...taxClassification,
  }, { transaction: t }));
};

const getFundByType = async (fundType, t) => {
  const fund = await FundAccount.findOne({ where: { fund_type: fundType }, transaction: t, lock: t ? t.LOCK.UPDATE : undefined });
  if (!fund) throw new Error(`Kas "${fundType}" tidak ditemukan. Pastikan seeder sudah dijalankan.`);
  return fund;
};

const getFundById = async (id, t) => {
  const fund = await FundAccount.findByPk(id, { transaction: t, lock: t ? t.LOCK.UPDATE : undefined });
  if (!fund) throw new Error('Kas tidak ditemukan');
  return fund;
};

const getAllFundAccounts = async () => {
  return await FundAccount.findAll();
};

const creditFund = async (
  fundType,
  amount,
  referenceType,
  referenceId,
  description,
  t
) => {
  if (!t) return db.sequelize.transaction((transaction) => creditFund(
    fundType, amount, referenceType, referenceId, description, transaction
  ));
  const fund = await getFundByType(fundType, t);
  const newBalance = Number(fund.balance) + Number(amount);
  await fund.update({ balance: newBalance }, { transaction: t });

  await createFundTransaction(fund, amount, 'credit', referenceType, referenceId, description, t);

  logger.info(`Kredit kas [${fundType}] +${amount}`, { fundId: fund.id, referenceType, referenceId });
  return fund;
};

const debitFund = async (
  fundType,
  amount,
  referenceType,
  referenceId,
  description,
  t
) => {
  if (!t) return db.sequelize.transaction((transaction) => debitFund(
    fundType, amount, referenceType, referenceId, description, transaction
  ));
  const fund = await getFundByType(fundType, t);
  if (Number(fund.balance) < Number(amount)) {
    throw new Error(`Saldo kas "${fundType}" tidak cukup. Saldo: ${fund.balance}, Dibutuhkan: ${amount}`);
  }

  const newBalance = Number(fund.balance) - Number(amount);
  await fund.update({ balance: newBalance }, { transaction: t });

  await createFundTransaction(fund, amount, 'debit', referenceType, referenceId, description, t);

  logger.info(`Debit kas [${fundType}] -${amount}`, { fundId: fund.id, referenceType, referenceId });
  return fund;
};

const createManualTransaction = async (data, options = {}) => {
  const t = options.transaction || await db.sequelize.transaction();
  try {
    const fund = await getFundById(data.fund_account_id, t);
    const transactionDate = data.transaction_date || getBusinessDate();
    const category = data.category || 'lainnya';
    await assertPeriodOpen(transactionDate, t);
    const taxClassification = await getTaxClassification(transactionDate, category, t);

    const amountNum = Number(data.amount);
    const newBalance = data.type === 'credit' 
      ? Number(fund.balance) + amountNum 
      : Number(fund.balance) - amountNum;
    
    if (newBalance < 0) throw new Error('Saldo kas tidak mencukupi untuk transaksi debit ini');
    
    await fund.update({ balance: newBalance }, { transaction: t });

    const transaction = await FundTransaction.create({
      fund_account_id: data.fund_account_id,
      amount: amountNum,
      type: data.type,
      reference_type: 'manual',
      reference_id: 0,
      description: data.description,
      transaction_date: transactionDate,
      category,
      payment_method: data.payment_method || null,
      reference_number: data.reference_number || null,
      is_cash_movement: true,
      created_by: data.actor_id || null,
      ...taxClassification,
    }, { transaction: t });

    if (!options.transaction) await t.commit();
    logger.info(`Transaksi manual [${fund.fund_type}] ${data.type} ${amountNum}`, { id: transaction.id });
    return transaction;
  } catch (error) {
    if (!options.transaction) await t.rollback();
    throw error;
  }
};

const updateManualTransaction = async (id, data) => {
  const t = await db.sequelize.transaction();
  try {
    const trx = await FundTransaction.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!trx) throw new Error('Transaksi tidak ditemukan');
    if (trx.reference_type !== 'manual') throw new Error('Hanya transaksi manual yang dapat diubah');
    const reversal = await FundTransaction.findOne({ where: { reversal_of_id: id }, transaction: t });
    if (reversal) throw new Error('Transaksi yang sudah dibalik tidak dapat diubah');
    await assertPeriodOpen(trx.transaction_date, t);

    const fund = await getFundById(trx.fund_account_id, t);
    
    let currentBalance = Number(fund.balance);
    if (trx.type === 'credit') currentBalance -= Number(trx.amount);
    else currentBalance += Number(trx.amount);

    const newAmount = data.amount !== undefined ? Number(data.amount) : Number(trx.amount);
    const newType = data.type || trx.type;
    const newDescription = data.description ?? trx.description;
    const newDate = data.transaction_date ?? trx.transaction_date;
    const newCategory = data.category ?? trx.category;
    await assertPeriodOpen(newDate, t);
    const rawHistory = typeof trx.edit_history === 'string'
      ? JSON.parse(trx.edit_history)
      : trx.edit_history;
    const editHistory = Array.isArray(rawHistory) ? [...rawHistory] : [];
    editHistory.push({
      changed_at: new Date().toISOString(),
      changed_by: data.actor_id || null,
      before: {
        amount: Number(trx.amount),
        type: trx.type,
        description: trx.description,
        transaction_date: trx.transaction_date,
        category: trx.category,
        payment_method: trx.payment_method,
        reference_number: trx.reference_number,
        tax_mapping_id: trx.tax_mapping_id,
        tax_code: trx.tax_code,
        tax_label: trx.tax_label,
        tax_treatment: trx.tax_treatment,
        tax_review_status: trx.tax_review_status,
      },
    });

    let finalBalance = currentBalance;
    if (newType === 'credit') finalBalance += newAmount;
    else finalBalance -= newAmount;

    if (finalBalance < 0) throw new Error('Saldo kas tidak mencukupi setelah penyesuaian ini');

    await fund.update({ balance: finalBalance }, { transaction: t });
    const taxClassification = data.transaction_date !== undefined || data.category !== undefined
      ? await getTaxClassification(newDate, newCategory, t)
      : {
        tax_mapping_id: trx.tax_mapping_id,
        tax_code: trx.tax_code,
        tax_label: trx.tax_label,
        tax_treatment: trx.tax_treatment,
        tax_review_status: trx.tax_review_status,
      };
    await trx.update({
      amount: newAmount,
      type: newType,
      description: newDescription,
      transaction_date: newDate,
      category: newCategory,
      payment_method: data.payment_method === undefined ? trx.payment_method : data.payment_method,
      reference_number: data.reference_number === undefined ? trx.reference_number : data.reference_number,
      updated_by: data.actor_id || null,
      edit_history: editHistory,
      ...taxClassification,
    }, { transaction: t });

    await t.commit();
    logger.info(`Transaksi manual #${id} diperbarui`, { newAmount, newType, actorId: data.actor_id });
    return trx;
  } catch (error) {
    await t.rollback();
    throw error;
  }
};

const deleteManualTransaction = async (id, actorId = null, reason = null) => {
  const t = await db.sequelize.transaction();
  try {
    const trx = await FundTransaction.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!trx) throw new Error('Transaksi tidak ditemukan');
    if (trx.reference_type !== 'manual') throw new Error('Hanya transaksi manual yang dapat dihapus');
    if (trx.reversal_of_id) throw new Error('Transaksi pembalikan tidak dapat dibalik');
    const existingReversal = await FundTransaction.findOne({
      where: { reversal_of_id: id },
      transaction: t,
    });
    if (existingReversal) {
      await t.commit();
      return existingReversal;
    }

    const fund = await getFundById(trx.fund_account_id, t);
    const reverseType = trx.type === 'credit' ? 'debit' : 'credit';
    const reversalDate = getBusinessDate();
    await assertPeriodOpen(reversalDate, t);
    const newBalance = reverseType === 'debit'
      ? Number(fund.balance) - Number(trx.amount)
      : Number(fund.balance) + Number(trx.amount);

    if (newBalance < 0) throw new Error('Tidak dapat menghapus transaksi: saldo kas hasil pembalikan akan negatif');

    await fund.update({ balance: newBalance }, { transaction: t });
    const reversal = await FundTransaction.create({
      fund_account_id: fund.id,
      amount: trx.amount,
      type: reverseType,
      reference_type: 'manual',
      reference_id: trx.id,
      description: `Pembalikan transaksi #${trx.id}${reason ? `: ${reason}` : ''}`,
      transaction_date: reversalDate,
      category: trx.category || 'lainnya',
      payment_method: trx.payment_method,
      is_cash_movement: trx.is_cash_movement,
      reversal_of_id: trx.id,
      created_by: actorId,
      tax_mapping_id: trx.tax_mapping_id,
      tax_code: trx.tax_code,
      tax_label: trx.tax_label,
      tax_treatment: trx.tax_treatment,
      tax_review_status: trx.tax_review_status,
      tax_review_note: trx.tax_review_note,
    }, { transaction: t });

    await t.commit();
    logger.info(`Transaksi manual #${id} dibalik`, { reversalId: reversal.id, actorId });
    return reversal;
  } catch (error) {
    await t.rollback();
    throw error;
  }
};

const creditFundById = async (
  fundAccountId,
  amount,
  referenceType,
  referenceId,
  description,
  t
) => {
  if (!t) return db.sequelize.transaction((transaction) => creditFundById(
    fundAccountId, amount, referenceType, referenceId, description, transaction
  ));
  const fund = await getFundById(fundAccountId, t);
  const newBalance = Number(fund.balance) + Number(amount);
  await fund.update({ balance: newBalance }, { transaction: t });

  await createFundTransaction(fund, amount, 'credit', referenceType, referenceId, description, t);

  logger.info(`Kredit kas [id:${fundAccountId}] +${amount}`, { referenceType, referenceId });
  return fund;
};

const getFundsSummary = async () => {
  const funds = await FundAccount.findAll();
  const total = funds.reduce((sum, f) => sum + Number(f.balance), 0);
  return { funds, total };
};

const getFundTransactions = async (fundAccountId, page = 1, limit = 20) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;
  const fund = await getFundById(fundAccountId);
  const { count, rows } = await FundTransaction.findAndCountAll({
    where: { fund_account_id: fundAccountId },
    include: [{
      model: db.FinancialEvidence,
      as: 'evidence',
      attributes: ['id', 'original_name', 'mime_type', 'file_size', 'createdAt'],
      where: { deleted_at: null },
      required: false,
    }],
    distinct: true,
    order: [['transaction_date', 'DESC'], ['id', 'DESC']],
    limit: safeLimit,
    offset,
  });
  return {
    fund,
    transactions: rows,
    total: count,
    page: safePage,
    totalPages: Math.ceil(count / safeLimit),
  };
};

const getTransactions = async (filters = {}) => {
  const page = filters.page || 1;
  const limit = Math.min(100, filters.limit || 20);
  const where = {};

  if (filters.from || filters.to) {
    where.transaction_date = {};
    if (filters.from) where.transaction_date[Op.gte] = filters.from;
    if (filters.to) where.transaction_date[Op.lte] = filters.to;
  }
  if (filters.fund_account_id) where.fund_account_id = filters.fund_account_id;
  if (filters.type) where.type = filters.type;
  if (filters.category) where.category = filters.category;
  if (filters.q) {
    const query = filters.q.replace(/[\\%_]/g, '\\$&');
    where[Op.or] = [
      { description: { [Op.like]: `%${query}%` } },
      { reference_number: { [Op.like]: `%${query}%` } },
    ];
  }

  const { count, rows } = await FundTransaction.findAndCountAll({
    where,
    include: [
      { model: FundAccount, as: 'fundAccount', attributes: ['id', 'name', 'fund_type'] },
      {
        model: db.FinancialEvidence,
        as: 'evidence',
        attributes: ['id', 'original_name', 'mime_type', 'file_size', 'createdAt'],
        where: { deleted_at: null },
        required: false,
      },
    ],
    distinct: true,
    order: [['transaction_date', 'DESC'], ['id', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });
  return { transactions: rows, total: count, page, limit, totalPages: Math.ceil(count / limit) };
};

const getCashFlowSummary = async ({ from, to }) => {
  const rows = await db.sequelize.query(
    `SELECT COALESCE(category, 'lainnya') AS category,
      SUM(CASE WHEN type = 'credit' THEN amount ELSE 0 END) AS cash_in,
      SUM(CASE WHEN type = 'debit' THEN amount ELSE 0 END) AS cash_out
     FROM FundTransactions
     WHERE is_cash_movement = 1 AND transaction_date >= :from AND transaction_date <= :to
     GROUP BY COALESCE(category, 'lainnya')
     ORDER BY category`,
    { replacements: { from, to }, type: QueryTypes.SELECT }
  );
  const byCategory = rows.map((row) => {
    const cashIn = Number(row.cash_in || 0);
    const cashOut = Number(row.cash_out || 0);
    return { category: row.category, cash_in: cashIn, cash_out: cashOut, net: cashIn - cashOut };
  });
  const cashIn = byCategory.reduce((sum, row) => sum + row.cash_in, 0);
  const cashOut = byCategory.reduce((sum, row) => sum + row.cash_out, 0);
  return {
    period: { from, to },
    cash_in: cashIn,
    cash_out: cashOut,
    net_cash_flow: cashIn - cashOut,
    by_category: byCategory,
  };
};

module.exports = {
  getFundByType,
  getFundById,
  getAllFundAccounts,
  creditFund,
  debitFund,
  createManualTransaction,
  updateManualTransaction,
  deleteManualTransaction,
  creditFundById,
  getFundsSummary,
  getFundTransactions,
  getTransactions,
  getCashFlowSummary,
  assertPeriodOpen,
  getTaxClassification,
};
