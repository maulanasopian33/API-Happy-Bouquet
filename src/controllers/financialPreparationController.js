const fs = require('fs');
const path = require('path');
const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const preparationService = require('../services/financialPreparationService');
const {
  idParam,
  yearParam,
  taxProfileSchema,
  taxMappingSchema,
  transactionTaxReviewSchema,
  closePeriodSchema,
  reopenPeriodSchema,
  bankImportSchema,
} = require('../validators/financialPreparationValidator');

const handleError = (res, error) => {
  if (error.name === 'ZodError') return validationErrorResponse(res, error, 'Validasi data gagal', 422);
  return errorResponse(res, error.message || 'Permintaan gagal diproses');
};

const getTaxProfile = async (req, res) => {
  try {
    const year = yearParam.parse(req.params.year);
    return successResponse(res, 'Profil pajak berhasil diambil', await preparationService.getTaxProfile(year));
  } catch (error) {
    return handleError(res, error);
  }
};

const saveTaxProfile = async (req, res) => {
  try {
    const year = yearParam.parse(req.params.year);
    const data = taxProfileSchema.parse(req.body);
    return successResponse(res, 'Profil pajak berhasil disimpan', await preparationService.saveTaxProfile({
      ...data,
      tax_year: year,
    }, req.user.id));
  } catch (error) {
    return handleError(res, error);
  }
};

const getTaxMappings = async (req, res) => {
  try {
    const year = yearParam.parse(req.params.year);
    return successResponse(res, 'Pemetaan kategori berhasil diambil', await preparationService.getTaxMappings(year));
  } catch (error) {
    return handleError(res, error);
  }
};

const saveTaxMapping = async (req, res) => {
  try {
    const year = yearParam.parse(req.params.year);
    const data = taxMappingSchema.parse(req.body);
    return successResponse(res, 'Pemetaan kategori berhasil disimpan', await preparationService.saveTaxMapping({
      ...data,
      tax_year: year,
    }, req.user.id));
  } catch (error) {
    return handleError(res, error);
  }
};

const reviewTransactionTax = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    const data = transactionTaxReviewSchema.parse(req.body);
    return successResponse(res, 'Klasifikasi pajak transaksi berhasil ditinjau', await preparationService.reviewTransactionTax(id, data, req.user.id));
  } catch (error) {
    return handleError(res, error);
  }
};

const getAnnualTaxReport = async (req, res) => {
  try {
    const year = yearParam.parse(req.params.year);
    return successResponse(res, 'Paket persiapan pajak berhasil dibuat', await preparationService.getAnnualTaxReport(year));
  } catch (error) {
    return handleError(res, error);
  }
};

const downloadAnnualTaxReportCsv = async (req, res) => {
  try {
    const year = yearParam.parse(req.params.year);
    const csv = await preparationService.annualReportCsv(year);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="happy-bouquet-persiapan-pajak-${year}.csv"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.status(200).send(`\uFEFF${csv}`);
  } catch (error) {
    return handleError(res, error);
  }
};

const getPeriodCloses = async (_req, res) => {
  try {
    return successResponse(res, 'Daftar tutup periode berhasil diambil', await preparationService.getPeriodCloses());
  } catch (error) {
    return handleError(res, error);
  }
};

const closePeriod = async (req, res) => {
  try {
    const data = closePeriodSchema.parse(req.body);
    const result = await preparationService.closePeriod(data, req.user.id);
    return successResponse(res, 'Periode berhasil ditutup', result, 201);
  } catch (error) {
    return handleError(res, error);
  }
};

const reopenPeriod = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    const { reason } = reopenPeriodSchema.parse(req.body);
    return successResponse(res, 'Periode berhasil dibuka kembali', await preparationService.reopenPeriod(id, reason, req.user.id));
  } catch (error) {
    return handleError(res, error);
  }
};

const importBankCsv = async (req, res) => {
  try {
    const fundId = idParam.parse(req.params.fundId);
    const result = await preparationService.importBankCsv(fundId, req.file, req.user.id);
    return successResponse(res, 'Mutasi bank berhasil diimpor', result, 201);
  } catch (error) {
    return handleError(res, error);
  }
};

const getBankImports = async (_req, res) => {
  try {
    return successResponse(res, 'Riwayat impor mutasi berhasil diambil', await preparationService.listBankImports());
  } catch (error) {
    return handleError(res, error);
  }
};

const getBankImport = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    return successResponse(res, 'Detail impor mutasi berhasil diambil', await preparationService.getBankImport(id));
  } catch (error) {
    return handleError(res, error);
  }
};

const matchBankLine = async (req, res) => {
  try {
    const lineId = idParam.parse(req.params.id);
    const transactionId = idParam.parse(String(req.body.transaction_id));
    const result = await preparationService.matchBankLine(lineId, transactionId, req.user.id);
    return successResponse(res, 'Baris mutasi berhasil dicocokkan', result);
  } catch (error) {
    return handleError(res, error);
  }
};

const getBankLineMatches = async (req, res) => {
  try {
    const lineId = idParam.parse(req.params.id);
    return successResponse(res, 'Kandidat transaksi berhasil dicari', await preparationService.getBankLineMatches(lineId));
  } catch (error) {
    return handleError(res, error);
  }
};

const createTransactionFromBankLine = async (req, res) => {
  try {
    const lineId = idParam.parse(req.params.id);
    const data = bankImportSchema.parse(req.body);
    const result = await preparationService.createTransactionFromBankLine(lineId, data, req.user.id);
    return successResponse(res, 'Transaksi buku kas berhasil dibuat dari mutasi', result, 201);
  } catch (error) {
    return handleError(res, error);
  }
};

const addEvidence = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    const result = await preparationService.addEvidence(id, req.file, req.user.id);
    return successResponse(res, 'Bukti transaksi berhasil diunggah', result, 201);
  } catch (error) {
    if (req.file && req.file.path) {
      try {
        await fs.promises.unlink(req.file.path);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') return handleError(res, cleanupError);
      }
    }
    return handleError(res, error);
  }
};

const listEvidence = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    return successResponse(res, 'Daftar bukti transaksi berhasil diambil', await preparationService.listEvidence(id));
  } catch (error) {
    return handleError(res, error);
  }
};

const downloadEvidence = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    const { evidence, path: filePath } = await preparationService.getEvidenceFile(id);
    await fs.promises.access(filePath, fs.constants.R_OK);
    res.set({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'",
    });
    return res.download(filePath, path.basename(evidence.original_name), { headers: { 'Content-Type': evidence.mime_type } }, (error) => {
      if (error && !res.headersSent) handleError(res, error);
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const deleteEvidence = async (req, res) => {
  try {
    const id = idParam.parse(req.params.id);
    return successResponse(res, 'Bukti transaksi berhasil diarsipkan', await preparationService.deleteEvidence(id, req.user.id));
  } catch (error) {
    return handleError(res, error);
  }
};

module.exports = {
  getTaxProfile,
  saveTaxProfile,
  getTaxMappings,
  saveTaxMapping,
  reviewTransactionTax,
  getAnnualTaxReport,
  downloadAnnualTaxReportCsv,
  getPeriodCloses,
  closePeriod,
  reopenPeriod,
  importBankCsv,
  getBankImports,
  getBankImport,
  getBankLineMatches,
  matchBankLine,
  createTransactionFromBankLine,
  addEvidence,
  listEvidence,
  downloadEvidence,
  deleteEvidence,
};
