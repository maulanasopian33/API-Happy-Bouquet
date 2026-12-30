const { Router } = require('express');
const { authenticateToken, authorizeRoles } = require('../middlewares/authMiddleware');
const ctrl = require('../controllers/financialController');
const preparationCtrl = require('../controllers/financialPreparationController');
const {
  createFinancialEvidenceUploader,
  createFinancialCsvUploader,
} = require('../middlewares/uploadMiddleware');

const router = Router();
const adminOnly = authorizeRoles('admin', 'super_admin');
const uploadEvidence = createFinancialEvidenceUploader().single('file');
const uploadBankCsv = createFinancialCsvUploader().single('file');

// GET  /api/financial/funds              — daftar semua kas (admin)
router.get('/funds', authenticateToken, adminOnly, ctrl.getAllFundAccounts);

// GET  /api/financial/funds/summary      — ringkasan saldo semua kas (admin)
router.get('/funds/summary', authenticateToken, adminOnly, ctrl.getFundsSummary);

// GET  /api/financial/transactions       — daftar transaksi terfilter (admin)
router.get('/transactions', authenticateToken, adminOnly, ctrl.getTransactions);

// GET  /api/financial/cash-flow          — ringkasan arus kas berdasarkan periode (admin)
router.get('/cash-flow', authenticateToken, adminOnly, ctrl.getCashFlowSummary);

// GET   /api/financial/funds/:id/transactions — riwayat transaksi kas tertentu (admin)
router.get('/funds/:id/transactions', authenticateToken, adminOnly, ctrl.getFundTransactions);

// Manual Transactions Entry (Advanced Finance)
// POST  /api/financial/transactions — buat transaksi manual (admin)
router.post('/transactions', authenticateToken, adminOnly, ctrl.createManualTransaction);

// PATCH /api/financial/transactions/:id — update transaksi manual (admin)
router.patch('/transactions/:id', authenticateToken, adminOnly, ctrl.updateManualTransaction);

// DELETE /api/financial/transactions/:id — hapus transaksi manual (admin)
router.delete('/transactions/:id', authenticateToken, adminOnly, ctrl.deleteManualTransaction);

router.get('/tax-preparation/:year/profile', authenticateToken, adminOnly, preparationCtrl.getTaxProfile);
router.put('/tax-preparation/:year/profile', authenticateToken, adminOnly, preparationCtrl.saveTaxProfile);
router.get('/tax-preparation/:year/mappings', authenticateToken, adminOnly, preparationCtrl.getTaxMappings);
router.put('/tax-preparation/:year/mappings', authenticateToken, adminOnly, preparationCtrl.saveTaxMapping);
router.get('/tax-preparation/:year/report', authenticateToken, adminOnly, preparationCtrl.getAnnualTaxReport);
router.get('/tax-preparation/:year/report.csv', authenticateToken, adminOnly, preparationCtrl.downloadAnnualTaxReportCsv);
router.patch('/transactions/:id/tax-review', authenticateToken, adminOnly, preparationCtrl.reviewTransactionTax);

router.get('/period-closes', authenticateToken, adminOnly, preparationCtrl.getPeriodCloses);
router.post('/period-closes', authenticateToken, adminOnly, preparationCtrl.closePeriod);
router.post('/period-closes/:id/reopen', authenticateToken, adminOnly, preparationCtrl.reopenPeriod);

router.get('/bank-imports', authenticateToken, adminOnly, preparationCtrl.getBankImports);
router.post('/bank-imports/:fundId', authenticateToken, adminOnly, uploadBankCsv, preparationCtrl.importBankCsv);
router.get('/bank-imports/:id', authenticateToken, adminOnly, preparationCtrl.getBankImport);
router.get('/bank-lines/:id/matches', authenticateToken, adminOnly, preparationCtrl.getBankLineMatches);
router.post('/bank-lines/:id/match', authenticateToken, adminOnly, preparationCtrl.matchBankLine);
router.post('/bank-lines/:id/create-transaction', authenticateToken, adminOnly, preparationCtrl.createTransactionFromBankLine);

router.get('/transactions/:id/evidence', authenticateToken, adminOnly, preparationCtrl.listEvidence);
router.post('/transactions/:id/evidence', authenticateToken, adminOnly, uploadEvidence, preparationCtrl.addEvidence);
router.get('/evidence/:id/download', authenticateToken, adminOnly, preparationCtrl.downloadEvidence);
router.delete('/evidence/:id', authenticateToken, adminOnly, preparationCtrl.deleteEvidence);

module.exports = router;
