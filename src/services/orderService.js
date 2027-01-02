const db = require('../models');
const logger = require('../utils/logger');
const { creditFund, debitFund } = require('./fundService');
const { createInvoice } = require('./invoiceService');
const { sendInAppNotification, sendEmailNotification } = require('./notificationService');
const publicOrderService = require('./publicOrderService');

const Order = db.Order;
const Product = db.Product;
const ProductCostTemplate = db.ProductCostTemplate;
const OrderCostItem = db.OrderCostItem;
const sequelize = db.sequelize;

const generateOrderCode = async () => {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  const count = await Order.count();
  const seq = String(count + 1).padStart(3, '0');
  return `ORD-${dateStr}-${seq}`;
};

const createOrder = async (data) => {
  const product = await Product.findByPk(data.product_id);
  if (!product) throw new Error('Produk tidak ditemukan');
  if (!product.is_active) throw new Error('Produk tidak aktif, tidak bisa dipesan');

  const templates = await ProductCostTemplate.findAll({
    where: { product_id: data.product_id }
  });

  for (const tpl of templates) {
    if (tpl.cost_type === 'material') {
      const match = tpl.name.match(/(.+) x(\d+)$/);
      if (match) {
        const matName = match[1].trim();
        const itemQty = parseInt(match[2], 10);
        const totalNeeded = itemQty * data.quantity;

        const material = await db.Material.findOne({ where: { name: matName } });
        if (material && material.stock < totalNeeded) {
          throw new Error(`Stok bahan baku tidak mencukupi: ${matName} (Butuh: ${totalNeeded}, Ada: ${material.stock})`);
        }
      }
    }
  }

  const total_price = Number(product.price) * data.quantity;
  const order_code = await generateOrderCode();

  const order = await Order.create({
    ...data,
    order_code,
    total_price,
    status: 'pending',
    payment_status: 'unpaid',
  });

  logger.info('Order berhasil dibuat (lulus validasi stok)', { orderId: order.id, order_code, total_price });
  return order;
};

const publicDetail = (pub) => {
  const rawItems = typeof pub.items === 'string' ? JSON.parse(pub.items) : (pub.items || []);
  const payments = pub.commerce?.payments || [];
  const isPaid = ['confirmed', 'in_production', 'completed'].includes(pub.status);
  return {
    id: pub.order_number,
    public_order_id: pub.id,
    order_code: pub.order_number,
    customer_name: pub.customer_name,
    customer_phone: pub.customer_phone,
    delivery_address: pub.delivery_address,
    delivery_date: pub.delivery_date,
    delivery_slot: pub.delivery_slot,
    reservation_expires_at: pub.reservation_expires_at,
    payment_method_name: pub.payment_method_name,
    total_price: pub.total_price,
    subtotal_price: pub.subtotal_price,
    shipping_cost: pub.shipping_cost,
    shipping_option_name: pub.shipping_option_name,
    amount_due_now: pub.amount_due_now,
    remaining_amount: pub.remaining_amount,
    paid_amount: pub.paid_amount,
    status: pub.status === 'pending_payment' ? 'pending' : pub.status,
    payment_status: pub.payment_status || (isPaid ? 'paid' : 'unpaid'),
    channel: pub.channel || 'Web',
    notes: pub.notes,
    createdAt: pub.createdAt,
    updatedAt: pub.updatedAt,
    is_public: true,
    recipient: pub.commerce?.recipient,
    reminders: pub.commerce?.reminders,
    finalized: pub.commerce?.finalized,
    payments,
    refund_amount: payments.reduce((sum, payment) => {
      const amount = Number(payment.amount);
      return payment.type === 'refund' && Number.isFinite(amount) ? sum + amount : sum;
    }, 0),
    refund_reason: pub.commerce?.reason,
    promo: pub.commerce?.promo,
    items: rawItems,
    reminder_sent: pub.commerce?.reminder_sent,
    costItems: pub.commerce?.costs || [],
  };
};

const getAllOrders = async (page = 1, limit = 20, customerId, filters = {}) => {
  const offset = (page - 1) * limit;
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const status = String(filters.status || 'all');
  const queue = {
    partial: "payment_status = 'partial'",
    today: "delivery_date = :today AND status NOT IN ('completed','cancelled')",
    expiring: "status = 'pending' AND reservation_expires_at <= :until",
  };
  const conditions = [];
  if (status !== 'all') conditions.push(Object.hasOwn(queue, status) ? queue[status] : 'status = :status');
  if (filters.channel && filters.channel !== 'all') conditions.push('channel = :channel');
  if (filters.q) conditions.push('(code LIKE :search OR customer_name LIKE :search)');
  // Urutkan kedua tabel dahulu. Ambil detail hanya untuk ID pada halaman terpilih.
  const source = `FROM (
    SELECT o.id, 0 AS web, o.createdAt, o.order_code AS code, u.name AS customer_name,
      IF(o.order_type='reseller','Reseller','Direct') AS channel, o.status, o.payment_status,
      NULL AS delivery_date, NULL AS reservation_expires_at
    FROM Orders o LEFT JOIN Users u ON o.customer_id=u.id
    ${customerId ? 'WHERE o.customer_id = :customerId' : `UNION ALL
    SELECT id, 1, createdAt, order_number, customer_name, channel,
      IF(status='pending_payment','pending',status), payment_status, delivery_date, reservation_expires_at
    FROM PublicOrders`}
  ) AS merged ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}`;
  const options = {
    type: db.Sequelize.QueryTypes.SELECT,
    replacements: { customerId: customerId || null, limit, offset, today, until: new Date(Date.now() + 3600000),
      status, channel: String(filters.channel || ''), search: '%' + String(filters.q || '').slice(0,100) + '%' },
  };
  const [[{ total }], ids] = await Promise.all([
    sequelize.query('SELECT COUNT(*) AS total ' + source, options),
    sequelize.query('SELECT id, web ' + source + ' ORDER BY createdAt DESC, web DESC, id DESC LIMIT :limit OFFSET :offset', options),
  ]);
  const [standard, storefront] = await Promise.all([
    Order.findAll({ where: { id: ids.filter(i => !i.web).map(i => i.id) }, include: [
      { model: Product, as: 'product' },
      { model: db.User, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] },
    ] }),
    db.PublicOrder.findAll({ where: { id: ids.filter(i => i.web).map(i => i.id) } }),
  ]);
  const rows = new Map();
  for (const row of standard) {
    const o = row.toJSON();
    rows.set('0:' + o.id, { ...o, customer_name: o.customer?.name || 'Customer #' + o.customer_id,
      channel: o.order_type === 'reseller' ? 'Reseller' : 'Direct' });
  }
  for (const p of storefront) rows.set('1:' + p.id, publicDetail(p));
  return { orders: ids.map(i => rows.get(i.web + ':' + i.id)).filter(Boolean),
    total: Number(total), page, totalPages: Math.ceil(total / limit) };
};

const getOrderById = async (id) => {
  if (typeof id === 'string' && /^HB-\d{6}-\d{4}$/.test(id)) {
    const pub = await db.PublicOrder.findOne({ where: { order_number: id } });
    if (!pub) throw new Error('Order tidak ditemukan');
    return publicDetail(pub);
  }

  const order = await Order.findByPk(id, {
    include: [
      { model: Product, as: 'product' },
      { model: db.User, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] },
      { model: OrderCostItem, as: 'costItems' },
    ],
  });
  if (!order) throw new Error('Order tidak ditemukan');
  return order;
};

const confirmPayment = async (orderId, actor) => {
  if (typeof orderId === 'string' && /^HB-\d{6}-\d{4}$/.test(orderId)) {
    await publicOrderService.confirmPayment(orderId, actor);
    return getOrderById(orderId);
  }
  const t = await sequelize.transaction();
  try {
    const order = await Order.findByPk(orderId, {
      include: [
        { model: Product, as: 'product' },
        { model: db.User, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] }
      ],
      transaction: t,
    });
    if (!order) throw new Error('Order tidak ditemukan');
    if (order.payment_status === 'paid') throw new Error('Pembayaran sudah dikonfirmasi sebelumnya');
    if (order.status === 'cancelled') throw new Error('Order sudah dibatalkan');

    await order.update({ payment_status: 'paid', status: 'confirmed' }, { transaction: t });

    const templates = await ProductCostTemplate.findAll({
      where: { product_id: order.product_id },
      transaction: t,
    });

    let totalCOGS = 0;
    let totalLabor = 0;

    if (templates.length > 0) {
      const costItems = templates.map((tpl) => {
        const scaledAmount = Number(tpl.amount) * order.quantity;
        if (['material', 'overhead'].includes(tpl.cost_type)) totalCOGS += scaledAmount;
        if (tpl.cost_type === 'labor') totalLabor += scaledAmount;
        return {
          order_id: orderId,
          name: tpl.name,
          cost_type: tpl.cost_type,
          amount: scaledAmount,
          is_paid: false,
        };
      });
      await OrderCostItem.bulkCreate(costItems, { transaction: t });
    }

    const revenue = Number(order.total_price);

    await creditFund(
      'capital',
      revenue,
      'order',
      orderId,
      `Pendapatan order ${order.order_code}`,
      t
    );

    if (totalCOGS > 0) {
      await debitFund(
        'capital',
        totalCOGS,
        'cost_item',
        orderId,
        `Biaya bahan baku & overhead order ${order.order_code}`,
        t
      );
    }

    if (templates.length > 0) {
      for (const tpl of templates) {
        if (tpl.cost_type === 'material') {
           const match = tpl.name.match(/(.+) x(\d+)$/);
           if (match) {
             const matName = match[1].trim();
             const itemQty = parseInt(match[2], 10);
             const totalDeductQty = itemQty * order.quantity;
             
             const material = await db.Material.findOne({ where: { name: matName }, transaction: t });
             if (material) {
               await material.update({ stock: material.stock - totalDeductQty }, { transaction: t });
               
               if (material.stock - totalDeductQty <= material.min_stock) {
                 logger.warn(`LOW STOCK ALERT: Material "${material.name}" stock is at ${material.stock - totalDeductQty}, which is below or equal to min_stock (${material.min_stock})!`);
               }
             }
           }
        }
      }
    }

    if (totalLabor > 0) {
      await creditFund(
        'worker_fee',
        totalLabor,
        'order',
        orderId,
        `Upah pekerja order ${order.order_code} (belum dibayar)`,
        t
      );
    }

    await t.commit();
    logger.info('Pembayaran order dikonfirmasi & kas diperbarui', { orderId, revenue, totalCOGS, totalLabor });

    try {
      const invoice = await createInvoice(orderId);
      
      const customer = order.customer;
      if (customer) {
        await sendInAppNotification(customer.id, 'order_confirmed', { order_code: order.order_code });
        if (customer.email) {
          await sendEmailNotification(
            customer.email,
            'order_invoice',
            {
              customer_name: customer.name,
              invoice_number: invoice.invoice_number,
              order_code: order.order_code,
            },
            customer.id
          );
        }
      }
    } catch (invErr) {
      logger.error('Gagal generate invoice atau kirim notifikasi setelah konfirmasi pembayaran', { orderId, error: invErr });
    }

    return await getOrderById(orderId);
  } catch (err) {
    await t.rollback();
    logger.error('Konfirmasi pembayaran gagal, transaksi di-rollback', { orderId, error: err });
    throw err;
  }
};

const confirmRemainingPayment = async (orderId, actor) => {
  if (typeof orderId !== 'string' || !/^HB-\d{6}-\d{4}$/.test(orderId)) {
    throw new Error('Konfirmasi sisa pembayaran hanya tersedia untuk pesanan publik.');
  }
  await publicOrderService.confirmRemainingPayment(orderId, actor);
  return getOrderById(orderId);
};

const updateOrderStatus = async (orderId, status) => {
  if (typeof orderId === 'string' && /^HB-\d{6}-\d{4}$/.test(orderId)) {
    await publicOrderService.transitionPublicOrder(orderId, status);
    return getOrderById(orderId);
  }
  const t = await sequelize.transaction();
  try {
    const order = await Order.findByPk(orderId, { transaction: t });
    if (!order) throw new Error('Order tidak ditemukan');
    if (order.status === 'cancelled') throw new Error('Order sudah dibatalkan');
    if (status === 'cancelled' && order.payment_status === 'paid') {
      throw new Error('Order yang sudah dibayar tidak bisa dibatalkan langsung. Hubungi admin.');
    }

    await order.update({ status }, { transaction: t });

    if (order.order_type === 'reseller') {
      if (status === 'completed') {
        const earning = await db.ResellerEarning.findOne({
          where: { order_id: orderId },
          transaction: t
        });
        if (earning) {
          await earning.update({ status: 'earned', earned_at: new Date() }, { transaction: t });
        }

        if (order.reseller_id) {
          const reseller = await db.Reseller.findByPk(order.reseller_id, { transaction: t });
          if (reseller) {
            await reseller.increment('total_orders', { by: 1, transaction: t });
          }
        }

        if (order.client_id) {
          const client = await db.ResellerClient.findByPk(order.client_id, { transaction: t });
          if (client) {
            await client.update({
              total_orders: client.total_orders + 1,
              last_order_at: new Date()
            }, { transaction: t });
          }
        }
      } else if (status === 'cancelled') {
        const earning = await db.ResellerEarning.findOne({
          where: { order_id: orderId },
          transaction: t
        });
        if (earning) {
          await earning.update({ status: 'cancelled' }, { transaction: t });
        }
      }
    }

    await t.commit();
    logger.info('Status order diperbarui', { orderId, status });

    try {
      await sendInAppNotification(order.customer_id, 'order_status_changed', {
        order_code: order.order_code,
        status: status,
      });
    } catch (notifErr) {
      logger.error('Gagal kirim notifikasi status order', { orderId, error: notifErr });
    }

    return order;
  } catch (err) {
    await t.rollback();
    logger.error('Gagal memperbarui status order', { orderId, error: err });
    throw err;
  }
};

const payWorkerFees = async (orderId) => {
  const t = await sequelize.transaction();
  try {
    const order = await Order.findByPk(orderId, { transaction: t });
    if (!order) throw new Error('Order tidak ditemukan');

    const unpaidLabor = await OrderCostItem.findAll({
      where: { order_id: orderId, cost_type: 'labor', is_paid: false },
      transaction: t,
    });

    if (unpaidLabor.length === 0) throw new Error('Tidak ada fee pekerja yang belum dibayar');

    const totalToPay = unpaidLabor.reduce((sum, item) => sum + Number(item.amount), 0);

    await OrderCostItem.update(
      { is_paid: true },
      { where: { order_id: orderId, cost_type: 'labor', is_paid: false }, transaction: t }
    );

    await debitFund(
      'worker_fee',
      totalToPay,
      'cost_item',
      orderId,
      `Pembayaran upah pekerja order ${order.order_code}`,
      t
    );

    await t.commit();
    logger.info('Fee pekerja berhasil dibayar', { orderId, totalToPay });
    return { orderId, totalPaid: totalToPay };
  } catch (err) {
    await t.rollback();
    logger.error('Pembayaran fee pekerja gagal', { orderId, error: err });
    throw err;
  }
};

module.exports = {
  createOrder,
  getAllOrders,
  getOrderById,
  confirmPayment,
  confirmRemainingPayment,
  updateOrderStatus,
  payWorkerFees,
};
