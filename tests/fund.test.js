const db = require('../src/models');
const fundService = require('../src/services/fundService');
const financialPreparationService = require('../src/services/financialPreparationService');
const reportService = require('../src/services/reportService');
const {
  transactionListQuerySchema,
  cashFlowQuerySchema,
  productSalesQuerySchema,
} = require('../src/validators/fundValidator');

const today = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
};

describe('Fund Service', () => {
  beforeAll(async () => {
    await db.sequelize.sync({ force: true });
    
    // Setup Fund Account
    await db.FundAccount.create({ 
      name: 'Modal Test', 
      fund_type: 'capital', 
      balance: 100000 
    });
  });

  afterAll(async () => {
    await db.sequelize.close();
  });

  it('harus menambah saldo dengan creditFund', async () => {
    await fundService.creditFund('capital', 50000, 'manual', 0, 'Tambah modal');
    
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    expect(Number(fund.balance)).toBe(150000);

    const trx = await db.FundTransaction.findOne({ where: { fund_account_id: fund.id, type: 'credit' } });
    expect(Number(trx.amount)).toBe(50000);
  });

  it('harus mengurangi saldo dengan debitFund', async () => {
    await fundService.debitFund('capital', 30000, 'manual', 0, 'Beli kertas');
    
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    expect(Number(fund.balance)).toBe(120000);
  });

  it('harus gagal jika debit melebihi saldo', async () => {
    await expect(
      fundService.debitFund('capital', 200000, 'manual', 0, 'Beli emas')
    ).rejects.toThrow(/Saldo kas "capital" tidak cukup/);
  });

  it('harus bisa mengambil ringkasan dana', async () => {
    const summary = await fundService.getFundsSummary();
    expect(summary.funds.length).toBe(1);
    expect(summary.total).toBe(120000);
  });

  it('memvalidasi rentang tanggal dan batas pagination', () => {
    expect(transactionListQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31', limit: '100' }).success).toBe(true);
    expect(transactionListQuerySchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success).toBe(false);
    expect(transactionListQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
    expect(cashFlowQuerySchema.safeParse({ from: '2026-02-30', to: '2026-03-01' }).success).toBe(false);
    expect(productSalesQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31', limit: '101' }).success).toBe(false);
  });

  it('mencatat metadata, memfilter transaksi, dan membalik tanpa menghapus riwayat', async () => {
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    const balanceBefore = Number(fund.balance);
    const transaction = await fundService.createManualTransaction({
      fund_account_id: fund.id,
      amount: 1500,
      type: 'credit',
      description: 'Pemasukan bunga rekening',
      transaction_date: today(),
      category: 'lainnya',
      payment_method: 'transfer',
      reference_number: 'REF-001',
      actor_id: 7,
    });

    expect(transaction.transaction_date).toBe(today());
    expect(transaction.created_by).toBe(7);
    expect(transaction.is_cash_movement).toBe(true);

    const updatedTransaction = await fundService.updateManualTransaction(transaction.id, {
      amount: 2000,
      category: 'lainnya',
      actor_id: 8,
    });
    expect(updatedTransaction.edit_history).toHaveLength(1);
    expect(updatedTransaction.edit_history[0].before.amount).toBe(1500);

    const filtered = await fundService.getTransactions({
      from: today(),
      to: today(),
      category: 'lainnya',
      page: 1,
      limit: 20,
    });
    expect(filtered.transactions.map((row) => row.id)).toContain(transaction.id);

    const reversal = await fundService.deleteManualTransaction(transaction.id, 9, 'Salah catat');
    const repeatedReversal = await fundService.deleteManualTransaction(transaction.id, 9, 'Salah catat');
    const original = await db.FundTransaction.findByPk(transaction.id);
    const reversalCount = await db.FundTransaction.count({ where: { reversal_of_id: transaction.id } });
    const updatedFund = await db.FundAccount.findByPk(fund.id);

    expect(reversal.id).toBe(repeatedReversal.id);
    expect(reversalCount).toBe(1);
    expect(original).not.toBeNull();
    expect(Number(updatedFund.balance)).toBe(balanceBefore);
    await expect(fundService.updateManualTransaction(transaction.id, { description: 'Sudah dibalik' }))
      .rejects.toThrow('Transaksi yang sudah dibalik tidak dapat diubah');
  });

  it('menghitung arus kas per kategori tanpa memasukkan alokasi internal', async () => {
    const account = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    await db.FundAccount.create({ name: 'Profit Test', fund_type: 'owner_profit', balance: 0 });

    await fundService.creditFund('capital', 10000, 'order', 101, 'Penjualan order');
    await fundService.debitFund('capital', 2000, 'cost_item', 101, 'Biaya bahan');
    await fundService.creditFund('owner_profit', 5000, 'profit_allocation', 101, 'Alokasi profit');

    const summary = await fundService.getCashFlowSummary({ from: today(), to: today() });
    expect(summary.cash_in).toBe(62000);
    expect(summary.cash_out).toBe(34000);
    expect(summary.net_cash_flow).toBe(28000);
    expect(summary.by_category.some((row) => row.category === 'alokasi_internal')).toBe(false);
    expect(account).not.toBeNull();
  });

  it('merangkum penjualan produk lunas beserta biaya order dalam periode', async () => {
    const customer = await db.User.create({
      name: 'Pelanggan Uji',
      email: 'finance-report@example.test',
      password: 'not-a-real-password',
      role: 'customer',
    });
    const product = await db.Product.create({
      name: 'Buket Uji',
      slug: 'buket-uji-finance',
      price: 10000,
    });
    const createdAt = new Date(`${today()}T05:00:00.000Z`);
    const paidOrder = await db.Order.create({
      order_code: 'FINANCE-PAID-001',
      customer_id: customer.id,
      product_id: product.id,
      quantity: 2,
      total_price: 20000,
      payment_status: 'paid',
      createdAt,
      updatedAt: createdAt,
    });
    await db.Order.create({
      order_code: 'FINANCE-UNPAID-001',
      customer_id: customer.id,
      product_id: product.id,
      quantity: 9,
      total_price: 90000,
      payment_status: 'unpaid',
      createdAt,
      updatedAt: createdAt,
    });
    await db.OrderCostItem.bulkCreate([
      { order_id: paidOrder.id, name: 'Bahan', cost_type: 'material', amount: 2000 },
      { order_id: paidOrder.id, name: 'Upah', cost_type: 'labor', amount: 1000 },
    ]);

    const report = await reportService.getProductSalesReport({
      from: today(),
      to: today(),
      limit: 20,
    });
    const productReport = report.products.find((row) => row.product_id === product.id);

    expect(productReport.units_sold).toBe(2);
    expect(productReport.order_count).toBe(1);
    expect(productReport.revenue).toBe(20000);
    expect(productReport.gross_profit).toBe(18000);
    expect(productReport.net_profit).toBe(17000);
  });

  it('menyimpan nomor pajak terenkripsi dan hanya mengembalikan nomor tersamarkan', async () => {
    const taxYear = Number(today().slice(0, 4));
    const profile = await financialPreparationService.saveTaxProfile({
      tax_year: taxYear,
      taxpayer_type: 'individual',
      taxpayer_name: 'Pemilik Uji',
      tax_id: '1234567890123456',
      accounting_basis: 'cash',
      fiscal_start_date: `${taxYear}-01-01`,
      fiscal_end_date: `${taxYear}-12-31`,
    }, 7);
    const stored = await db.FinancialTaxProfile.findOne({ where: { tax_year: taxYear } });

    expect(stored.tax_id_encrypted).not.toContain('1234567890123456');
    expect(profile.tax_id_encrypted).toBeUndefined();
    expect(profile.tax_id_masked).toBe('••••••3456');
  });

  it('menetralisir formula spreadsheet di uraian ekspor CSV', async () => {
    const taxYear = Number(today().slice(0, 4));
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    await fundService.createManualTransaction({
      fund_account_id: fund.id,
      amount: 25,
      type: 'credit',
      description: '  =HYPERLINK("https://example.test")',
      transaction_date: today(),
      category: 'lainnya',
    });

    const csv = await financialPreparationService.annualReportCsv(taxYear);
    expect(csv).toContain(`"'  =HYPERLINK(""https://example.test"")"`);
  });

  it('mengimpor CSV mutasi dengan delimiter titik koma dan menolak impor file identik', async () => {
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    const csv = [
      'Tanggal;Uraian;Debit;Kredit;Referensi',
      `${today()};Pembelian bahan;1.234,56;0;BANK-001`,
    ].join('\r\n');
    const upload = {
      buffer: Buffer.from(csv, 'utf8'),
      originalname: 'mutasi-bank.csv',
    };
    const imported = await financialPreparationService.importBankCsv(fund.id, upload, 7);

    expect(imported.rows).toHaveLength(1);
    expect(Number(imported.rows[0].amount)).toBe(1234.56);
    expect(imported.rows[0].type).toBe('debit');
    expect(imported.rows[0].status).toBe('unmatched');
    await expect(financialPreparationService.importBankCsv(fund.id, upload, 7))
      .rejects.toThrow('File mutasi ini sudah pernah diimpor');
  });

  it('menerapkan pemetaan tahun transaksi pada catatan baru', async () => {
    const taxYear = Number(today().slice(0, 4));
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    const mapping = await financialPreparationService.saveTaxMapping({
      tax_year: taxYear,
      operational_category: 'lainnya',
      tax_label: 'Penghasilan lain untuk ditinjau',
      tax_treatment: 'income',
    }, 7);
    const transaction = await fundService.createManualTransaction({
      fund_account_id: fund.id,
      amount: 25,
      type: 'credit',
      description: 'Transaksi untuk pengujian klasifikasi',
      transaction_date: today(),
      category: 'lainnya',
    });

    expect(transaction.tax_mapping_id).toBe(mapping.id);
    expect(transaction.tax_treatment).toBe('income');
    expect(transaction.tax_review_status).toBe('reviewed');
  });

  it('mengizinkan periode ditutup kembali setelah dibuka dengan alasan', async () => {
    const period = { period_start: '1900-01-01', period_end: '1900-01-31', close_note: 'Tutup awal' };
    const closed = await financialPreparationService.closePeriod(period, 7);
    await financialPreparationService.reopenPeriod(closed.id, 'Koreksi dokumen pendukung', 7);
    const reclosed = await financialPreparationService.closePeriod(period, 8);

    expect(reclosed.status).toBe('closed');
    expect(reclosed.closed_by).toBe(8);
    expect(reclosed.reopen_reason).toBeNull();
  });

  it('mencegah penambahan transaksi pada periode yang sudah ditutup', async () => {
    const fund = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
    const balanceBefore = Number(fund.balance);
    await db.FinancialPeriodClose.create({
      period_start: '2000-01-01',
      period_end: '2000-01-31',
      status: 'closed',
      closed_at: new Date(),
    });

    await expect(fundService.createManualTransaction({
      fund_account_id: fund.id,
      amount: 100,
      type: 'credit',
      description: 'Transaksi pada periode terkunci',
      transaction_date: '2000-01-15',
      category: 'lainnya',
    })).rejects.toThrow(/sudah ditutup/);
    const fundAfter = await db.FundAccount.findByPk(fund.id);
    expect(Number(fundAfter.balance)).toBe(balanceBefore);
  });
});
