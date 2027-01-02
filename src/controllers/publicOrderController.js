const logger = require('../utils/logger');
const db = require('../models');
const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const publicOrderService = require('../services/publicOrderService');
const { manualOrderTrackingSchema } = require('../validators/orderValidator');
const { z } = require('zod');

const deliverySlots = ['Pagi (09.00–12.00)', 'Siang (13.00–16.00)', 'Sore (17.00–20.00)'];
const validDate = (value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const createPublicOrderSchema = z.object({
  idempotency_key: z.string().min(16).max(64).optional(),
  customer_name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(255),
  customer_phone: z.string().regex(/^(?:\+?62|0)8\d{8,11}$/, 'Nomor telepon tidak valid'),
  delivery_address: z.string().trim().max(500).optional(),
  delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(validDate, 'Tanggal tidak valid').optional(),
  delivery_slot: z.enum(deliverySlots).optional(),
  analytics_session: z.string().regex(/^hb_sess_[a-z0-9_]{8,80}$/).optional(),
  quote_version: z.string().length(64).optional(),
  recipient: z.object({ name: z.string().trim().min(2).max(100), phone: z.string().regex(/^(?:\+?62|0)8\d{8,11}$/) }).optional(),
  reminders: z.boolean().optional(),
  promo_code: z.string().trim().min(1).max(64).optional(),
  notes: z.string().max(1000).optional(),
  shipping_option_id: z.number().int().positive().optional(),
  bank_id: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  payment_method_id: z.string().min(1).max(100).optional(),
  items: z.array(
    z.object({
      product_id: z.number().int().positive(),
      qty: z.number().int().min(1).max(100),
      variants: z.record(z.string(), z.string()).default({}),
      option_ids: z.object({
        size: z.string().max(100).optional(), wrapping: z.string().max(100).optional(),
        addons: z.array(z.string().max(100)).max(50).optional(),
      }).optional(),
      greeting: z.string().max(500).optional(),
    })
  ).min(1, 'Minimal 1 item').max(50),
  channel: z.enum(['Web', 'WhatsApp', 'Shopee', 'TikTok']).default('Web'),
}).superRefine((data, ctx) => {
  if (data.channel === 'Web') {
    if (!data.delivery_date) {
      ctx.addIssue({ code: 'custom', path: ['delivery_date'], message: 'Tanggal pengiriman wajib diisi.' });
    }
    if (!data.delivery_slot) {
      ctx.addIssue({ code: 'custom', path: ['delivery_slot'], message: 'Slot waktu wajib dipilih.' });
    }
  }
});

const createPublicOrder = async (req, res) => {
  try {
    const data = createPublicOrderSchema.parse(req.body);
    const headerKey = req.get('Idempotency-Key');
    if (headerKey && data.idempotency_key && headerKey !== data.idempotency_key) {
      return errorResponse(res, 'Kunci checkout pada header dan isi pesanan berbeda.', null, 422);
    }
    const idempotencyKey = headerKey || data.idempotency_key;
    if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 64) {
      return errorResponse(res, 'Kunci checkout tidak valid. Muat ulang halaman dan coba kembali.', null, 422);
    }

    const result = await publicOrderService.createPublicOrder(data, idempotencyKey);
    res.set('Cache-Control', 'no-store');
    const { order } = result;
    const rawItems = typeof order.items === 'string' ? JSON.parse(order.items) : (order.items || []);
    if (result.created) {
      logger.info('Pesanan publik masuk', {
        order_number: order.order_number,
        subtotal_price: order.subtotal_price,
        shipping_cost: order.shipping_cost,
      });

      try {
        await require('../services/orderAlerts').alertAdmins(order);
      } catch (notificationError) {
        logger.warn('Gagal broadcast SSE pesanan baru publik:', notificationError.message);
      }
    }

    return successResponse(
      res,
      result.created ? 'Pesanan berhasil diterima' : 'Pesanan sebelumnya berhasil dipulihkan',
      {
        order_number: order.order_number,
        token: order.commerce?.token,
        discount: order.commerce?.promo?.discount || 0,
        reservation_expires_at: order.reservation_expires_at,
        subtotal_price: Number(order.subtotal_price),
        shipping_cost: Number(order.shipping_cost),
        shipping_option_name: order.shipping_option_name,
        total_price: Number(order.total_price),
        amount_due_now: Number(order.amount_due_now),
        remaining_amount: Number(order.remaining_amount),
        paid_amount: Number(order.paid_amount),
        payment_status: order.payment_status,
        items: rawItems.map((item) => ({
          product_id: item.product_id,
          name: item.name,
          qty: item.qty,
          price: Number(item.price),
          variants: item.variants || {},
          greeting: item.greeting || null,
        })),
        status: order.status,
        idempotent_replay: !result.created,
      },
      result.created ? 201 : 200
    );
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Data pesanan tidak valid', 422);
    if (err.name === 'PublicOrderError') return errorResponse(res, err.message, null, err.statusCode);
    logger.error('Gagal membuat pesanan publik', { error: err.message });
    return errorResponse(res, 'Gagal menyimpan pesanan, silakan coba lagi.', null, 500);
  }
};

const getPublicOrderTracking = async (req, res) => {
  try {
    const { orderNumber } = req.params;
    if (/^ORD-/.test(orderNumber)) {
      res.set('Cache-Control', 'no-store');
      if (req.method !== 'POST' || !/^ORD-\d{8}-\d{3,}$/.test(orderNumber)) {
        return errorResponse(res, 'Pesanan tidak ditemukan', null, 404);
      }

      const parsed = manualOrderTrackingSchema.safeParse(req.body);
      if (!parsed.success) {
        return errorResponse(res, 'Masukkan email pelanggan yang valid.', { code: 'VALIDATION_ERROR' }, 422);
      }

      const order = await db.Order.findOne({
        where: { order_code: orderNumber },
        include: [
          { model: db.Product, as: 'product', attributes: ['name'] },
          { model: db.User, as: 'customer', attributes: ['email', 'name'] },
        ],
      });
      if (!order || order.customer?.email?.trim().toLowerCase() !== parsed.data.email.toLowerCase()) {
        return errorResponse(res, 'Pesanan tidak ditemukan atau email tidak sesuai.', null, 404);
      }

      const statuses = ['pending', 'confirmed', 'in_production', 'completed'];
      const currentIndex = statuses.indexOf(order.status);
      return successResponse(res, 'Status pesanan ditemukan', {
        order_number: order.order_code,
        customer_name: order.customer.name.slice(0, 3) + '***',
        status: order.status,
        payment_status: order.payment_status,
        items: [{ name: order.product?.name || 'Produk', qty: order.quantity }],
        tracking_steps: statuses.map((status, index) => ({
          status,
          label: {
            pending: 'Pesanan Dicatat',
            confirmed: 'Pembayaran Dikonfirmasi',
            in_production: 'Sedang Dibuat',
            completed: 'Selesai',
          }[status],
          done: index <= currentIndex && order.status !== 'cancelled',
        })),
      });
    }

    if (!/^HB-\d{6}-\d{4}$/.test(orderNumber)) {
      return errorResponse(res, 'Pesanan tidak ditemukan', null, 404);
    }

    const order = await db.PublicOrder.findOne({ where: { order_number: orderNumber } });
    if (!order) return errorResponse(res, 'Pesanan tidak ditemukan', null, 404);

    res.set('Cache-Control', 'no-store');
    const verified = req.method === 'POST' && !!order.commerce?.token && req.body?.token === order.commerce.token;
    if (req.method === 'POST' && !verified) return errorResponse(res, 'Bukti pesanan tidak valid', null, 403);
    const maskedName = order.customer_name.slice(0, 3) + '***';
    const rawItems = typeof order.items === 'string' ? JSON.parse(order.items) : (order.items || []);
    const publicItems = rawItems.map((item) => ({ name: item.name, qty: item.qty, ...(verified && {
      product_id: item.product_id, price: Number(item.price), variants: item.variants || {},
    }) }));
    const statusSteps = ['pending_payment', 'confirmed', 'in_production', 'completed'];
    const currentIndex = statusSteps.indexOf(order.status);

    return successResponse(res, 'Data pesanan ditemukan', {
      order_number: order.order_number,
      customer_name: verified ? order.customer_name : maskedName,
      ...(verified && {
        ...await publicOrderService.paymentDetails(order),
        ...await require('../services/invoiceService').getPublicInvoiceReference(order),
        payment_status: order.payment_status, total_price: Number(order.total_price), paid_amount: Number(order.paid_amount),
        shipping_cost: Number(order.shipping_cost), finalized: !!order.commerce.finalized,
        amount_due_now: Number(order.amount_due_now), remaining_amount: Number(order.remaining_amount),
        discount: order.commerce.promo?.discount || 0, reservation_expires_at: order.reservation_expires_at,
      }),
      status: order.status,
      channel: order.channel,
      delivery_date: order.delivery_date,
      delivery_slot: order.delivery_slot,
      expired: ['pending_payment', 'cancelled'].includes(order.status) && !!order.reservation_expires_at && new Date(order.reservation_expires_at) <= new Date(),
      created_at: order.createdAt,
      items: publicItems,
      cancelled: order.status === 'cancelled',
      tracking_steps: statusSteps.map((status, index) => ({
        status,
        label: {
          pending_payment: 'Menunggu Pembayaran',
          confirmed: 'Pesanan Dikonfirmasi',
          in_production: 'Sedang Dibuat',
          completed: 'Siap / Terkirim',
        }[status],
        done: index <= currentIndex && order.status !== 'cancelled',
      })),
    });
  } catch (err) {
    logger.error('Gagal mengambil tracking pesanan publik', { error: err.message });
    return errorResponse(res, 'Gagal mengambil data pesanan', null, 500);
  }
};

const quote = async (req, res) => {
  try {
    const data = createPublicOrderSchema.parse(req.body);
    const result = await publicOrderService.quote(data);
    res.set('Cache-Control', 'no-store');
    return successResponse(res, 'Estimasi harga', result);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Periksa data pembeli dan jadwal', 422);
    return errorResponse(res, err.statusCode ? err.message : 'Gagal menghitung harga', null, err.statusCode || 500);
  }
};

module.exports = { quote, createPublicOrder, getPublicOrderTracking };
