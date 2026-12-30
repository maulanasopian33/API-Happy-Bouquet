const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parse } = require('csv-parse/sync');
const { Op } = require('sequelize');
const db = require('../models');
const { encrypt } = require('../utils/encryption');
const { financeEvidenceRoot } = require('../middlewares/uploadMiddleware');
const fundService = require('./fundService');
const reportService = require('./reportService');

const taxTreatments = [
  'needs_review',
  'income',
  'deductible_expense',
  'nondeductible_expense',
  'asset',
  'capital',
  'loan',
  'internal',
  'excluded',
];

const maskTaxId = (last4) => (last4 ? `••••••${last4}` : null);

const getTaxProfile = async (taxYear) => {
  const profile = await db.FinancialTaxProfile.findOne({ where: { tax_year: taxYear } });
  if (!profile) return null;
  const result = profile.toJSON();
  delete result.tax_id_encrypted;
  result.tax_id_masked = maskTaxId(profile.tax_id_last4);
  return result;
};

const saveTaxProfile = async (data, actorId) => {
  const values = {
    tax_year: data.tax_year,
    taxpayer_type: data.taxpayer_type,
    taxpayer_name: data.taxpayer_name || null,
    accounting_basis: data.accounting_basis,
    tax_regime: data.tax_regime || null,
    is_pkp: data.is_pkp,
    fiscal_start_date: data.fiscal_start_date,
    fiscal_end_date: data.fiscal_end_date,
    consultant_notes: data.consultant_notes || null,
    updated_by: actorId,
  };
  if (data.tax_id !== undefined) {
    const taxId = data.tax_id ? data.tax_id.replace(/\s+/g, '') : null;
    values.tax_id_encrypted = taxId ? encrypt(taxId) : null;
    values.tax_id_last4 = taxId ? taxId.slice(-4) : null;
  }
  const [profile, created] = await db.FinancialTaxProfile.findOrCreate({
    where: { tax_year: data.tax_year },
    defaults: { ...values, created_by: actorId },
  });
  if (!created) await profile.update(values);
  return getTaxProfile(data.tax_year);
};

const getTaxMappings = async (taxYear) => db.FinancialTaxMapping.findAll({
  where: { tax_year: taxYear },
  order: [['operational_category', 'ASC']],
});

const saveTaxMapping = async (data, actorId) => {
  const [mapping, created] = await db.FinancialTaxMapping.findOrCreate({
    where: { tax_year: data.tax_year, operational_category: data.operational_category },
    defaults: { ...data, created_by: actorId, updated_by: actorId },
  });
  if (!created) await mapping.update({ ...data, updated_by: actorId });
  return mapping;
};

const reviewTransactionTax = async (id, data, actorId) => db.sequelize.transaction(async (dbTransaction) => {
  const transaction = await db.FundTransaction.findByPk(id, {
    transaction: dbTransaction,
    lock: dbTransaction.LOCK.UPDATE,
  });
  if (!transaction) throw new Error('Transaksi tidak ditemukan');
  await fundService.assertPeriodOpen(transaction.transaction_date, dbTransaction);
  const rawHistory = typeof transaction.tax_classification_history === 'string'
    ? JSON.parse(transaction.tax_classification_history)
    : transaction.tax_classification_history;
  const history = Array.isArray(rawHistory) ? [...rawHistory] : [];
  history.push({
    changed_at: new Date().toISOString(),
    changed_by: actorId,
    before: {
      tax_mapping_id: transaction.tax_mapping_id,
      tax_code: transaction.tax_code,
      tax_label: transaction.tax_label,
      tax_treatment: transaction.tax_treatment,
      tax_review_status: transaction.tax_review_status,
      tax_review_note: transaction.tax_review_note,
    },
  });
  const mapping = data.tax_mapping_id
    ? await db.FinancialTaxMapping.findByPk(data.tax_mapping_id, { transaction: dbTransaction })
    : null;
  if (data.tax_mapping_id && (!mapping || mapping.tax_year !== Number(String(transaction.transaction_date).slice(0, 4)))) {
    throw new Error('Pemetaan pajak tidak ditemukan atau bukan milik tahun transaksi');
  }
  await transaction.update({
    tax_mapping_id: mapping ? mapping.id : null,
    tax_code: mapping ? mapping.tax_code : (data.tax_code || null),
    tax_label: mapping ? mapping.tax_label : data.tax_label,
    tax_treatment: mapping ? mapping.tax_treatment : data.tax_treatment,
    tax_review_status: (mapping ? mapping.tax_treatment : data.tax_treatment) === 'needs_review'
      ? 'needs_review'
      : 'reviewed',
    tax_review_note: data.tax_review_note || null,
    tax_classification_history: history,
    updated_by: actorId,
  }, { transaction: dbTransaction });
  return transaction;
});

const getAnnualTaxReport = async (taxYear) => {
  const [profile, mappings] = await Promise.all([
    getTaxProfile(taxYear),
    getTaxMappings(taxYear),
  ]);
  const from = profile ? profile.fiscal_start_date : `${taxYear}-01-01`;
  const to = profile ? profile.fiscal_end_date : `${taxYear}-12-31`;
  const [transactions, productSales] = await Promise.all([
    db.FundTransaction.findAll({
      where: { transaction_date: { [Op.gte]: from, [Op.lte]: to } },
      include: [{
        model: db.FinancialEvidence,
        as: 'evidence',
        attributes: ['id'],
        where: { deleted_at: null },
        required: false,
      }],
      order: [['transaction_date', 'ASC'], ['id', 'ASC']],
    }),
    reportService.getProductSalesReport({ from, to, limit: 100 }),
  ]);
  const totals = Object.fromEntries(taxTreatments.map((treatment) => [treatment, { credit: 0, debit: 0, net: 0 }]));
  const review = { reviewed: 0, needs_review: 0, missing_evidence: 0 };
  const rows = transactions.map((transaction) => {
    const item = transaction.toJSON();
    const treatment = taxTreatments.includes(item.tax_treatment) ? item.tax_treatment : 'needs_review';
    const amount = Number(item.amount);
    totals[treatment][item.type] += amount;
    totals[treatment].net = totals[treatment].credit - totals[treatment].debit;
    if (item.tax_review_status === 'reviewed') review.reviewed += 1;
    else review.needs_review += 1;
    if (!item.evidence || item.evidence.length === 0) review.missing_evidence += 1;
    item.evidence_count = (item.evidence || []).length;
    delete item.evidence;
    return item;
  });
  return {
    tax_year: taxYear,
    fiscal_period: { from, to },
    scope_note: 'Ringkasan pendukung berdasarkan pencatatan internal; bukan SPT final atau penentuan perlakuan pajak.',
    profile,
    mappings,
    totals,
    review,
    transactions: rows,
    product_sales: productSales,
  };
};

const csvEscape = (value) => {
  const text = String(value == null ? '' : value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

const annualReportCsv = async (taxYear) => {
  const report = await getAnnualTaxReport(taxYear);
  const headings = [
    'Tanggal', 'Uraian', 'Kategori', 'Arah', 'Nominal', 'Perlakuan pajak',
    'Kode pajak', 'Status tinjauan', 'Jumlah bukti', 'Nomor referensi',
  ];
  const rows = report.transactions.map((transaction) => [
    transaction.transaction_date,
    transaction.description,
    transaction.category,
    transaction.type,
    transaction.amount,
    transaction.tax_treatment,
    transaction.tax_code,
    transaction.tax_review_status,
    transaction.evidence_count,
    transaction.reference_number,
  ]);
  return [headings, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
};

const getPeriodCloses = async () => db.FinancialPeriodClose.findAll({
  order: [['period_start', 'DESC']],
});

const closePeriod = async (data, actorId) => db.sequelize.transaction(async (transaction) => {
  const overlapping = await db.FinancialPeriodClose.findOne({
    where: {
      status: 'closed',
      period_start: { [Op.lte]: data.period_end },
      period_end: { [Op.gte]: data.period_start },
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (overlapping) throw new Error('Rentang periode bertabrakan dengan periode yang sudah ditutup');
  const record = await db.FinancialPeriodClose.findOne({
    where: { period_start: data.period_start, period_end: data.period_end },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (record) {
    if (record.status === 'closed') throw new Error('Periode tersebut sudah ditutup');
    await record.update({
      ...data,
      status: 'closed',
      closed_by: actorId,
      closed_at: new Date(),
      reopened_by: null,
      reopened_at: null,
      reopen_reason: null,
    }, { transaction });
    return record;
  }
  return db.FinancialPeriodClose.create({
    ...data,
    status: 'closed',
    closed_by: actorId,
    closed_at: new Date(),
  }, { transaction });
});

const reopenPeriod = async (id, reason, actorId) => {
  return db.sequelize.transaction(async (transaction) => {
    const record = await db.FinancialPeriodClose.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!record) throw new Error('Periode tutup tidak ditemukan');
    if (record.status !== 'closed') throw new Error('Periode ini sudah dibuka kembali');
    await record.update({
      status: 'reopened',
      reopened_by: actorId,
      reopened_at: new Date(),
      reopen_reason: reason,
    }, { transaction });
    return record;
  });
};

const normalizeHeader = (header) => String(header || '')
  .trim()
  .toLowerCase()
  .replace(/[\s_-]+/g, '');

const getColumn = (row, names) => {
  const key = Object.keys(row).find((candidate) => names.includes(normalizeHeader(candidate)));
  return key ? row[key] : undefined;
};

const parseBankDate = (value) => {
  const text = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const parsed = new Date(`${text}T00:00:00.000Z`);
    if (parsed.toISOString().slice(0, 10) !== text) throw new Error(`Tanggal mutasi tidak valid: ${text}`);
    return text;
  }
  const match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) throw new Error(`Tanggal mutasi tidak valid: ${text}`);
  const [, day, month, year] = match;
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (parsed.toISOString().slice(0, 10) !== date) throw new Error(`Tanggal mutasi tidak valid: ${text}`);
  return date;
};

const parseBankAmount = (value) => {
  let text = String(value || '').trim().replace(/[^\d,().\-]/g, '');
  const negative = text.startsWith('(') && text.endsWith(')');
  text = text.replace(/[()]/g, '');
  if (text.includes(',') && text.includes('.')) {
    text = text.lastIndexOf(',') > text.lastIndexOf('.')
      ? text.replace(/\./g, '').replace(',', '.')
      : text.replace(/,/g, '');
  } else if (text.includes(',')) {
    text = text.replace(',', '.');
  } else if ((text.match(/\./g) || []).length > 1) {
    text = text.replace(/\./g, '');
  }
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount === 0) throw new Error(`Nominal mutasi tidak valid: ${value}`);
  return negative ? -Math.abs(amount) : amount;
};

const parseOptionalBankAmount = (value) => {
  if (value === undefined || String(value).trim() === '') return 0;
  const cleaned = String(value).trim().replace(/[^\d,().\-]/g, '');
  if (/^0+(?:[.,]0+)?$/.test(cleaned)) return 0;
  return parseBankAmount(value);
};

const parseBankType = (value, amount) => {
  const type = normalizeHeader(value);
  if (['credit', 'kredit', 'cr', 'masuk', 'k'].includes(type)) return 'credit';
  if (['debit', 'db', 'keluar', 'd'].includes(type)) return 'debit';
  if (amount < 0) return 'debit';
  throw new Error('Kolom arah wajib berisi debit/kredit, kecuali nominal bertanda minus');
};

const buildFingerprint = (row) => crypto.createHash('sha256')
  .update([
    row.transaction_date,
    Number(row.amount).toFixed(2),
    row.type,
    row.description.toLowerCase().replace(/\s+/g, ' ').trim(),
    (row.reference_number || '').toLowerCase().trim(),
  ].join('|'))
  .digest('hex');

const importBankCsv = async (fundAccountId, file, actorId) => {
  if (!file || !Buffer.isBuffer(file.buffer)) throw new Error('File CSV wajib dilampirkan');
  const fund = await db.FundAccount.findByPk(fundAccountId);
  if (!fund) throw new Error('Pos dana tidak ditemukan');
  const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const firstLine = file.buffer.toString('utf8').split(/\r?\n/, 1)[0] || '';
  const delimiter = [';', '\t', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const parsedRows = parse(file.buffer, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: true,
    delimiter,
  });
  if (!parsedRows.length) throw new Error('CSV tidak memiliki baris transaksi');
  if (parsedRows.length > 10000) throw new Error('Maksimal 10.000 baris mutasi per file');

  const normalizedRows = parsedRows.map((row, index) => {
    const rawAmount = getColumn(row, ['amount', 'nominal', 'jumlah', 'debitkredit', 'nilai']);
    const rawCredit = getColumn(row, ['credit', 'kredit', 'masuk']);
    const rawDebit = getColumn(row, ['debit', 'keluar']);
    let amount;
    let type;
    if (rawAmount !== undefined) {
      amount = parseBankAmount(rawAmount);
      type = parseBankType(getColumn(row, ['type', 'arah', 'jenis', 'mutasi']), amount);
    } else {
      const credit = parseOptionalBankAmount(rawCredit);
      const debit = parseOptionalBankAmount(rawDebit);
      if ((credit > 0) === (debit > 0)) throw new Error(`Isi tepat satu kolom debit/kredit pada baris ${index + 2}`);
      amount = credit || -debit;
      type = credit ? 'credit' : 'debit';
    }
    const description = String(getColumn(row, ['description', 'deskripsi', 'keterangan', 'uraian', 'detail']) || '').trim();
    if (!description || description.length > 1000) throw new Error(`Uraian baris ${index + 2} wajib diisi (maksimal 1.000 karakter)`);
    const item = {
      row_number: index + 2,
      transaction_date: parseBankDate(getColumn(row, ['date', 'tanggal', 'transactiondate', 'tanggaltransaksi'])),
      description,
      amount: Math.abs(amount),
      type,
      reference_number: String(getColumn(row, ['referencenumber', 'nomorreferensi', 'referensi', 'noreferensi']) || '').trim().slice(0, 100) || null,
    };
    item.fingerprint = buildFingerprint(item);
    return item;
  });
  return db.sequelize.transaction(async (transaction) => {
    const existingImport = await db.FinancialBankImport.findOne({
      where: { fund_account_id: fundAccountId, file_sha256: fileHash },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (existingImport) throw new Error('File mutasi ini sudah pernah diimpor untuk pos dana tersebut');
    const existingLines = await db.FinancialBankStatementLine.findAll({
      attributes: ['fingerprint'],
      where: { fingerprint: { [Op.in]: normalizedRows.map((row) => row.fingerprint) } },
      transaction,
    });
    const seen = new Set(existingLines.map((line) => line.fingerprint));
    const importRecord = await db.FinancialBankImport.create({
      fund_account_id: fundAccountId,
      original_name: path.basename(file.originalname).slice(0, 255),
      file_sha256: fileHash,
      row_count: normalizedRows.length,
      imported_by: actorId,
    }, { transaction });
    const rows = normalizedRows.map((row) => {
      const duplicate = seen.has(row.fingerprint);
      seen.add(row.fingerprint);
      return {
        ...row,
        import_id: importRecord.id,
        status: duplicate ? 'duplicate' : 'unmatched',
      };
    });
    await db.FinancialBankStatementLine.bulkCreate(rows, { transaction });
    return getBankImport(importRecord.id, transaction);
  });
};

const getBankImport = async (id, transaction) => {
  const record = await db.FinancialBankImport.findByPk(id, {
    include: [{ model: db.FinancialBankStatementLine, as: 'rows', order: [['row_number', 'ASC']] }],
    transaction,
  });
  if (!record) throw new Error('Impor mutasi tidak ditemukan');
  return record;
};

const listBankImports = async () => db.FinancialBankImport.findAll({
  include: [{ model: db.FundAccount, as: 'fundAccount', attributes: ['id', 'name'] }],
  order: [['createdAt', 'DESC']],
});

const matchBankLine = async (lineId, transactionId, actorId) => db.sequelize.transaction(async (transaction) => {
  const line = await db.FinancialBankStatementLine.findByPk(lineId, {
    include: [{ model: db.FinancialBankImport, as: 'import' }],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!line) throw new Error('Baris mutasi tidak ditemukan');
  if (line.status !== 'unmatched') throw new Error('Hanya baris mutasi yang belum cocok dapat diproses');
  const ledger = await db.FundTransaction.findByPk(transactionId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!ledger) throw new Error('Transaksi buku kas tidak ditemukan');
  if (
    ledger.fund_account_id !== line.import.fund_account_id
    || ledger.transaction_date !== line.transaction_date
    || ledger.type !== line.type
    || Number(ledger.amount) !== Number(line.amount)
  ) {
    throw new Error('Tanggal, pos dana, arah, dan nominal harus sama untuk mencocokkan mutasi');
  }
  await line.update({
    status: 'matched',
    matched_transaction_id: ledger.id,
    matched_by: actorId,
    matched_at: new Date(),
  }, { transaction });
  return line;
});

const getBankLineMatches = async (lineId) => {
  const line = await db.FinancialBankStatementLine.findByPk(lineId, {
    include: [{ model: db.FinancialBankImport, as: 'import' }],
  });
  if (!line) throw new Error('Baris mutasi tidak ditemukan');
  if (line.status !== 'unmatched') return [];
  const candidates = await db.FundTransaction.findAll({
    where: {
      fund_account_id: line.import.fund_account_id,
      transaction_date: line.transaction_date,
      type: line.type,
      amount: line.amount,
    },
    attributes: ['id', 'description', 'reference_number', 'transaction_date', 'amount', 'type'],
    order: [['id', 'DESC']],
    limit: 20,
  });
  if (!candidates.length) return [];
  const alreadyMatched = await db.FinancialBankStatementLine.findAll({
    attributes: ['matched_transaction_id'],
    where: { matched_transaction_id: { [Op.in]: candidates.map((candidate) => candidate.id) } },
  });
  const matchedIds = new Set(alreadyMatched.map((row) => row.matched_transaction_id));
  return candidates.filter((candidate) => !matchedIds.has(candidate.id));
};

const createTransactionFromBankLine = async (lineId, data, actorId) => db.sequelize.transaction(async (transaction) => {
  const line = await db.FinancialBankStatementLine.findByPk(lineId, {
    include: [{ model: db.FinancialBankImport, as: 'import' }],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!line) throw new Error('Baris mutasi tidak ditemukan');
  if (line.status !== 'unmatched') throw new Error('Baris mutasi ini sudah diproses');
  const ledger = await fundService.createManualTransaction({
    fund_account_id: line.import.fund_account_id,
    amount: Number(line.amount),
    type: line.type,
    description: line.description,
    transaction_date: line.transaction_date,
    category: data.category,
    payment_method: data.payment_method || 'bank',
    reference_number: line.reference_number,
    actor_id: actorId,
  }, { transaction });
  await line.update({
    status: 'matched',
    matched_transaction_id: ledger.id,
    matched_by: actorId,
    matched_at: new Date(),
  }, { transaction });
  return ledger;
});

const addEvidence = async (transactionId, file, actorId) => {
  if (!file) throw new Error('Bukti transaksi wajib dilampirkan');
  const ledger = await db.FundTransaction.findByPk(transactionId);
  if (!ledger) throw new Error('Transaksi tidak ditemukan');
  await fundService.assertPeriodOpen(ledger.transaction_date);
  const fileBuffer = await fs.promises.readFile(file.path);
  const extension = path.extname(file.originalname).toLowerCase();
  const signatures = {
    '.jpg': fileBuffer.length >= 3 && fileBuffer[0] === 0xff && fileBuffer[1] === 0xd8 && fileBuffer[2] === 0xff,
    '.jpeg': fileBuffer.length >= 3 && fileBuffer[0] === 0xff && fileBuffer[1] === 0xd8 && fileBuffer[2] === 0xff,
    '.png': fileBuffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    '.webp': fileBuffer.length >= 12 && fileBuffer.toString('ascii', 0, 4) === 'RIFF' && fileBuffer.toString('ascii', 8, 12) === 'WEBP',
    '.pdf': fileBuffer.toString('ascii', 0, 5) === '%PDF-',
  };
  if (!Object.prototype.hasOwnProperty.call(signatures, extension) || !signatures[extension]) {
    await fs.promises.unlink(file.path);
    throw new Error('Isi file tidak sesuai format bukti yang diizinkan');
  }
  const currentCount = await db.FinancialEvidence.count({
    where: { fund_transaction_id: transactionId, deleted_at: null },
  });
  if (currentCount >= 20) {
    await fs.promises.unlink(file.path);
    throw new Error('Maksimal 20 bukti untuk setiap transaksi');
  }
  const evidence = await db.FinancialEvidence.create({
    fund_transaction_id: transactionId,
    storage_key: path.basename(file.filename),
    original_name: path.basename(file.originalname).slice(0, 255),
    mime_type: file.mimetype,
    file_size: file.size,
    sha256: crypto.createHash('sha256').update(fileBuffer).digest('hex'),
    uploaded_by: actorId,
  });
  return {
    id: evidence.id,
    fund_transaction_id: evidence.fund_transaction_id,
    original_name: evidence.original_name,
    mime_type: evidence.mime_type,
    file_size: evidence.file_size,
    uploaded_by: evidence.uploaded_by,
    createdAt: evidence.createdAt,
  };
};

const listEvidence = async (transactionId) => db.FinancialEvidence.findAll({
  where: { fund_transaction_id: transactionId, deleted_at: null },
  attributes: { exclude: ['storage_key', 'sha256'] },
  order: [['createdAt', 'DESC']],
});

const getEvidenceFile = async (id) => {
  const evidence = await db.FinancialEvidence.findOne({
    where: { id, deleted_at: null },
  });
  if (!evidence) throw new Error('Bukti tidak ditemukan');
  return {
    evidence,
    path: path.join(financeEvidenceRoot, path.basename(evidence.storage_key)),
  };
};

const deleteEvidence = async (id, actorId) => {
  const evidence = await db.FinancialEvidence.findOne({ where: { id, deleted_at: null } });
  if (!evidence) throw new Error('Bukti tidak ditemukan');
  const transaction = await db.FundTransaction.findByPk(evidence.fund_transaction_id);
  if (!transaction) throw new Error('Transaksi terkait tidak ditemukan');
  await fundService.assertPeriodOpen(transaction.transaction_date);
  await evidence.update({ deleted_at: new Date(), deleted_by: actorId });
  return {
    id: evidence.id,
    fund_transaction_id: evidence.fund_transaction_id,
    deleted_at: evidence.deleted_at,
    deleted_by: evidence.deleted_by,
  };
};

module.exports = {
  getTaxProfile,
  saveTaxProfile,
  getTaxMappings,
  saveTaxMapping,
  reviewTransactionTax,
  getAnnualTaxReport,
  annualReportCsv,
  getPeriodCloses,
  closePeriod,
  reopenPeriod,
  importBankCsv,
  getBankImport,
  listBankImports,
  getBankLineMatches,
  matchBankLine,
  createTransactionFromBankLine,
  addEvidence,
  listEvidence,
  getEvidenceFile,
  deleteEvidence,
};
