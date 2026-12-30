const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const fundService = require('../services/fundService');
const {
  createManualTransactionSchema,
  updateManualTransactionSchema,
  paginationQuerySchema,
  transactionListQuerySchema,
  cashFlowQuerySchema,
  deleteManualTransactionSchema,
  positiveIntParamSchema,
} = require('../validators/fundValidator');

const getAllFundAccounts = async (req, res) => {
  try {
    const funds = await fundService.getAllFundAccounts();
    return successResponse(res, 'Daftar kas berhasil diambil', funds);
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

const getFundsSummary = async (req, res) => {
  try {
    const summary = await fundService.getFundsSummary();
    return successResponse(res, 'Ringkasan saldo kas berhasil diambil', summary);
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

const getFundTransactions = async (req, res) => {
  try {
    const { page, limit } = paginationQuerySchema.parse(req.query);
    const fundId = positiveIntParamSchema.parse(req.params.id);
    const data = await fundService.getFundTransactions(fundId, page, limit);
    return successResponse(res, 'Riwayat transaksi kas berhasil diambil', data);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Parameter pencarian tidak valid', 422);
    return errorResponse(res, err.message, null, 404);
  }
};

const getTransactions = async (req, res) => {
  try {
    const filters = transactionListQuerySchema.parse(req.query);
    const data = await fundService.getTransactions(filters);
    return successResponse(res, 'Daftar transaksi berhasil diambil', data);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Parameter pencarian tidak valid', 422);
    return errorResponse(res, err.message);
  }
};

const getCashFlowSummary = async (req, res) => {
  try {
    const period = cashFlowQuerySchema.parse(req.query);
    const data = await fundService.getCashFlowSummary(period);
    return successResponse(res, 'Ringkasan arus kas berhasil diambil', data);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Rentang tanggal tidak valid', 422);
    return errorResponse(res, err.message);
  }
};

const createManualTransaction = async (req, res) => {
  try {
    const data = createManualTransactionSchema.parse(req.body);
    const transaction = await fundService.createManualTransaction({ ...data, actor_id: req.user.id });
    return successResponse(res, 'Transaksi manual berhasil dibuat', transaction, 201);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message);
  }
};

const updateManualTransaction = async (req, res) => {
  try {
    const data = updateManualTransactionSchema.parse(req.body);
    const id = positiveIntParamSchema.parse(req.params.id);
    const transaction = await fundService.updateManualTransaction(id, {
      ...data,
      actor_id: req.user.id,
    });
    return successResponse(res, 'Transaksi manual berhasil diperbarui', transaction);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message);
  }
};

const deleteManualTransaction = async (req, res) => {
  try {
    const { reason } = deleteManualTransactionSchema.parse(req.body || {});
    const id = positiveIntParamSchema.parse(req.params.id);
    await fundService.deleteManualTransaction(id, req.user.id, reason);
    return successResponse(res, 'Transaksi manual berhasil dibalik; riwayat asli tetap tersimpan');
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Alasan pembalikan tidak valid', 422);
    return errorResponse(res, err.message);
  }
};

module.exports = {
  getAllFundAccounts,
  getFundsSummary,
  getFundTransactions,
  getTransactions,
  getCashFlowSummary,
  createManualTransaction,
  updateManualTransaction,
  deleteManualTransaction,
};
