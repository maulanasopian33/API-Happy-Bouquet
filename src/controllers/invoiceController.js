const { successResponse, errorResponse } = require('../utils/response');
const invoiceService = require('../services/invoiceService');
const db = require('../models');
const path = require('path');
const fs = require('fs');

const Order = db.Order;
const PublicOrder = db.PublicOrder;

const findOrderForInvoice = async (identifier) => {
  if (/^HB-\d{6}-\d{4}$/.test(identifier)) {
    const order = await PublicOrder.findOne({ where: { order_number: identifier } });
    return order ? { order, isPublic: true } : null;
  }
  if (!/^\d+$/.test(identifier) || Number(identifier) <= 0) return null;
  const order = await Order.findByPk(Number(identifier));
  return order ? { order, isPublic: false } : null;
};

const getInvoiceByOrderId = async (req, res) => {
  try {
    const orderIdentifier = String(req.params.orderId);
    const result = await findOrderForInvoice(orderIdentifier);
    if (!result) {
      return errorResponse(res, 'Order tidak ditemukan', null, 404);
    }
    if (!req.user) {
      return errorResponse(res, 'Autentikasi diperlukan', null, 401);
    }
    if (!result.isPublic && !['admin', 'super_admin', 'staff'].includes(req.user.role)
      && result.order.customer_id !== req.user.id) {
      return errorResponse(res, 'Akses ditolak', null, 403);
    }

    const invoice = await invoiceService.getInvoiceByOrderId(orderIdentifier);
    const data = invoice.toJSON();
    return successResponse(res, 'Invoice berhasil diambil', {
      ...data,
      order_id: data.public_order_id ? orderIdentifier : data.order_id,
    });
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

const downloadInvoice = async (req, res) => {
  try {
    const orderIdentifier = String(req.params.orderId);
    const result = await findOrderForInvoice(orderIdentifier);
    if (!result) {
      return errorResponse(res, 'Order tidak ditemukan', null, 404);
    }
    if (!req.user) {
      return errorResponse(res, 'Autentikasi diperlukan', null, 401);
    }
    if (!result.isPublic && !['admin', 'super_admin', 'staff'].includes(req.user.role)
      && result.order.customer_id !== req.user.id) {
      return errorResponse(res, 'Akses ditolak', null, 403);
    }

    const invoice = await invoiceService.getInvoiceByOrderId(orderIdentifier);
    let filePath = path.join(__dirname, '../../storage/invoices', path.basename(invoice.pdf_file_path));
    if (!fs.existsSync(filePath)) {
      filePath = path.join(__dirname, '../../public', invoice.pdf_file_path);
    }
    if (!fs.existsSync(filePath)) {
      return errorResponse(res, 'Berkas PDF invoice tidak ditemukan', null, 404);
    }

    return res.download(filePath, `${invoice.invoice_number}.pdf`);
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

module.exports = {
  getInvoiceByOrderId,
  downloadInvoice,
};
