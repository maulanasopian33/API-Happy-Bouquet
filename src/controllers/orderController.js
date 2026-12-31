const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const orderService = require('../services/orderService');
const profitService = require('../services/profitService');
const { z } = require('zod');

const createOrderSchema = z.object({
  customer_id: z.number().int().positive('customer_id wajib diisi'),
  product_id: z.number().int().positive('product_id wajib diisi'),
  quantity: z.number().int().min(1, 'Kuantitas minimal 1').default(1),
  notes: z.string().optional(),
});

const allocateProfitSchema = z.object({
  allocations: z.array(
    z.object({
      fund_account_id: z.number().int().positive(),
      amount: z.number().positive('Jumlah alokasi harus lebih dari 0'),
    })
  ).min(1, 'Minimal 1 alokasi'),
});

const getAllOrders = async (req, res) => {
  try {
    const page = z.coerce.number().int().min(1).max(1000000).catch(1).parse(req.query.page);
    const limit = z.coerce.number().int().min(1).max(100).catch(20).parse(req.query.limit);
    const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
    const data = await orderService.getAllOrders(page, limit, customerId, req.query);
    return successResponse(res, 'Daftar order berhasil diambil', data);
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

const getOrderById = async (req, res) => {
  try {
    const order = await orderService.getOrderById(req.params.id);
    return successResponse(res, 'Order berhasil diambil', order);
  } catch (err) {
    return errorResponse(res, err.message, null, 404);
  }
};

const createOrder = async (req, res) => {
  try {
    const data = createOrderSchema.parse(req.body);
    const order = await orderService.createOrder(data);
    return successResponse(res, 'Order berhasil dibuat', order, 201);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message);
  }
};

const confirmPayment = async (req, res) => {
  try {
    const order = await orderService.confirmPayment(req.params.id, req.user.id);
    const message = order.is_public
      ? order.payment_status === 'partial'
        ? 'Pembayaran awal dikonfirmasi. Sisa pembayaran masih perlu dilunasi.'
        : 'Pembayaran pesanan publik berhasil dikonfirmasi.'
      : 'Pembayaran berhasil dikonfirmasi. Biaya produksi & kas otomatis diperbarui.';
    return successResponse(res, message, order);
  } catch (err) {
    return errorResponse(res, err.message, null, err.statusCode || 400);
  }
};

const confirmRemainingPayment = async (req, res) => {
  try {
    const order = await orderService.confirmRemainingPayment(req.params.id, req.user.id);
    return successResponse(res, 'Sisa pembayaran pesanan publik berhasil dikonfirmasi.', order);
  } catch (err) {
    return errorResponse(res, err.message, null, err.statusCode || 400);
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const allowedStatus = ['in_production', 'completed', 'cancelled'];
    const statusSchema = z.object({ status: z.enum(allowedStatus) });
    const { status } = statusSchema.parse(req.body);
    const order = await orderService.updateOrderStatus(req.params.id, status);
    return successResponse(res, `Status order diperbarui menjadi "${status}"`, order);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Status tidak valid', 422);
    return errorResponse(res, err.message, null, err.statusCode || 400);
  }
};

const payWorkerFees = async (req, res) => {
  try {
    const result = await orderService.payWorkerFees(Number(req.params.id));
    return successResponse(res, 'Fee pekerja berhasil dibayar', result);
  } catch (err) {
    return errorResponse(res, err.message, null, 400);
  }
};

const getOrderProfit = async (req, res) => {
  try {
    const profit = await profitService.calculateOrderProfit(Number(req.params.id));
    return successResponse(res, 'Kalkulasi profit order berhasil dihitung', profit);
  } catch (err) {
    return errorResponse(res, err.message, null, 404);
  }
};

const allocateProfit = async (req, res) => {
  try {
    const { allocations } = allocateProfitSchema.parse(req.body);
    const result = await profitService.allocateProfit(Number(req.params.id), allocations);
    return successResponse(res, 'Profit berhasil dialokasikan', result, 201);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message, null, 400);
  }
};

const editPublicOrder = async (req, res) => {
  try {
    const data = z.discriminatedUnion('action', [
      z.object({ action:z.literal('reminded') }),
      z.object({ action: z.literal('refund'), reason: z.string().trim().min(4).max(500), restock: z.boolean() }),
      z.object({ action: z.literal('fulfillment'), delivery_address: z.string().trim().min(2).max(500),
        shipping_cost: z.number().int().min(0).max(1e9), shipping_option_name: z.string().trim().min(1).max(255) }),
    ]).parse(req.body);
    await require('../services/publicOrderService').editPublicOrder(req.params.id, data, req.user.id);
    return successResponse(res, 'Pesanan diperbarui', await orderService.getOrderById(req.params.id));
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Data tidak valid', 422);
    return errorResponse(res, err.message, null, err.statusCode || 400);
  }
};

module.exports = {
  editPublicOrder,
  getAllOrders,
  getOrderById,
  createOrder,
  confirmPayment,
  confirmRemainingPayment,
  updateOrderStatus,
  payWorkerFees,
  getOrderProfit,
  allocateProfit,
};
