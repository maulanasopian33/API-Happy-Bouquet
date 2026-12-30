const crypto = require('crypto');
const db = require('../models');

const PublicOrder = db.PublicOrder;
const Product = db.Product;
const sequelize = db.sequelize;

class PublicOrderError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'PublicOrderError';
    this.statusCode = statusCode;
  }
}

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
};

const requestFingerprint = (data) =>
  crypto.createHash('sha256').update(JSON.stringify(canonicalize(data))).digest('hex');

const storedJson = (value, label) => {
  if (typeof value !== 'string') return value || {};
  try {
    return JSON.parse(value);
  } catch {
    throw new PublicOrderError(`Konfigurasi ${label} tidak valid. Hubungi admin toko.`, 503);
  }
};

const getSettingList = async (key) => {
  const setting = await db.StoreSetting.findOne({ where: { key } });
  if (!setting || !setting.value) return [];
  const parsed = storedJson(setting.value, key);
  if (!Array.isArray(parsed)) {
    throw new PublicOrderError(`Konfigurasi ${key} tidak valid. Hubungi admin toko.`, 503);
  }
  return parsed;
};

const cents = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new PublicOrderError('Harga produk tidak valid. Hubungi admin toko.', 503);
  return Math.round(number * 100);
};

const RESERVATION_DURATION_MS = 24 * 60 * 60 * 1000;

const categoryName = (product) =>
  String(product.category?.name || product.category?.NAME || '').toLowerCase();

const getConfiguredVariants = (product) => {
  const raw = storedJson(product.variants, `varian produk ${product.id}`);
  const category = categoryName(product);
  const flower = category.includes('bunga');
  const sizeLabel = category.includes('uang')
    ? 'Jumlah slot uang'
    : /snack|hampers/.test(category)
      ? 'Pilihan paket'
      : 'Ukuran buket';
  const sizes = Array.isArray(raw?.sizes)
    ? raw.sizes.flatMap((size) => {
        const title = size?.name || size?.label;
        if (!title || (!flower && /tangkai|mawar/i.test(title))) return [];
        const details = [flower && size.stems && !/tangkai/i.test(title) && size.stems, size.diameter].filter(Boolean);
        const modifier = cents(size.priceModifier ?? 0);
        if (cents(product.price) + modifier < 0) return [];
        return [{ name: [title, ...details].join(' • '), modifier }];
      })
    : [];
  const wrappings = Array.isArray(raw?.wrappings) ? raw.wrappings.filter((item) => item?.name) : [];
  const addons = Array.isArray(raw?.addons)
    ? raw.addons
        .filter((item) => item?.name && Number(item.price) >= 0)
        .map((item) => ({ name: item.name, price: cents(item.price) }))
    : [];

  return { sizeLabel, sizes, wrappings, addons };
};

const priceItem = (product, item) => {
  const values = item.variants || {};
  const { sizeLabel, sizes, wrappings, addons } = getConfiguredVariants(product);
  const allowedKeys = [sizeLabel, 'Pembungkus', 'Pelengkap'];
  if (Object.keys(values).some((key) => !allowedKeys.includes(key))) {
    throw new PublicOrderError(`Pilihan ${product.name} sudah berubah. Perbarui keranjang.`, 409);
  }

  const selectedSize = sizes.find((size) => size.name === values[sizeLabel]);
  if ((sizes.length && !selectedSize) || (values[sizeLabel] && !selectedSize)) {
    throw new PublicOrderError(`Pilih ukuran ${product.name} yang tersedia.`, 409);
  }
  if (values.Pembungkus && !wrappings.some((item) => item.name === values.Pembungkus)) {
    throw new PublicOrderError(`Pilihan pembungkus ${product.name} sudah tidak tersedia.`, 409);
  }

  const selectedAddonNames = values.Pelengkap ? values.Pelengkap.split(', ') : [];
  const selectedAddons = selectedAddonNames.map((name) => addons.find((item) => item.name === name));
  if (selectedAddons.some((item) => !item) || new Set(selectedAddonNames).size !== selectedAddonNames.length) {
    throw new PublicOrderError(`Pilihan pelengkap ${product.name} sudah berubah.`, 409);
  }

  const unitCents =
    cents(product.price) +
    (selectedSize?.modifier || 0) +
    selectedAddons.reduce((sum, item) => sum + item.price, 0);
  if (unitCents < 0) throw new PublicOrderError(`Harga ${product.name} tidak valid. Hubungi admin toko.`, 503);

  return {
    product_id: product.id,
    name: product.name,
    qty: item.qty,
    price: unitCents / 100,
    variants: values,
    greeting: item.greeting || null,
  };
};

const getShippingOption = async (id) => {
  if (!id) throw new PublicOrderError('Pilih opsi pengiriman yang tersedia.', 422);
  const options = await getSettingList('shipping_options');
  const option = options.find((item) => Number(item.id) === id && item.is_active !== false);
  if (!option || !option.name || option.cost == null || Number(option.cost) < 0 || !Number.isFinite(Number(option.cost))) {
    throw new PublicOrderError('Opsi pengiriman berubah. Muat ulang pilihan dan coba kembali.', 409);
  }
  return { id, name: option.name, cost: cents(option.cost) / 100 };
};

const getPaymentMethod = async (id) => {
  if (!id) throw new PublicOrderError('Pilih metode pembayaran yang tersedia.', 422);
  const methods = await getSettingList('payment_methods_config');
  const method = methods.find((item) => item.id === id && item.is_active !== false);
  if (!method && id === 'full_payment' && methods.length === 0) {
    return { id, name: 'Pembayaran penuh', rate: 1 };
  }
  const rate = Number(method?.rate);
  if (!method || !method.name || method.rate == null || !Number.isFinite(rate) || rate < 0 || rate > 1) {
    throw new PublicOrderError('Metode pembayaran berubah. Muat ulang pilihan dan coba kembali.', 409);
  }
  return { id: method.id, name: method.name, rate };
};

const earliestDeliveryDate = (days, now = Date.now()) =>
  new Date(now + 7 * 3600000 + Math.max(1, Math.ceil(Number(days) || 1)) * 86400000).toISOString().slice(0, 10);

const validateDelivery = (data, items) => {
  if (data.channel !== 'Web') return;
  const leadDays = Math.max(
    1,
    ...items.map((item) => (item.product.type === 'preorder' ? Number(item.product.preorder_duration) || 1 : 1))
  );
  if (!data.delivery_date || data.delivery_date < earliestDeliveryDate(leadDays)) {
    throw new PublicOrderError(`Tanggal pengiriman paling cepat ${earliestDeliveryDate(leadDays)}.`, 422);
  }
  if (!data.delivery_slot) throw new PublicOrderError('Pilih slot waktu pengiriman.', 422);
};

const getExistingOrder = async (key, fingerprint, options = {}) => {
  const existing = await PublicOrder.findOne({
    where: { idempotency_key: key },
    transaction: options.transaction,
    lock: options.lock,
  });
  if (existing && existing.request_fingerprint !== fingerprint) {
    throw new PublicOrderError('Kunci checkout sudah dipakai untuk data pesanan berbeda. Mulai checkout baru.', 409);
  }
  return existing;
};

const generateOrderNumber = () => {
  const date = new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  const rand = String(crypto.randomInt(1000, 10000));
  return `HB-${dd}${mm}${yy}-${rand}`;
};

const createPublicOrder = async (input, idempotencyKey, retries = 2) => {
  const data = { channel: 'Web', ...input };
  const fingerprintData = { ...data };
  delete fingerprintData.idempotency_key;
  const fingerprint = requestFingerprint(fingerprintData);
  let alreadyCreated = await getExistingOrder(idempotencyKey, fingerprint);
  if (
    alreadyCreated?.status === 'pending_payment' &&
    alreadyCreated.reservation_expires_at &&
    new Date(alreadyCreated.reservation_expires_at).getTime() <= Date.now()
  ) {
    await expirePendingOrder(alreadyCreated.id);
    alreadyCreated = await getExistingOrder(idempotencyKey, fingerprint);
  }
  if (alreadyCreated) return { order: alreadyCreated, created: false };

  const shipping = data.channel === 'Web' ? await getShippingOption(data.shipping_option_id) : null;
  const payment = data.channel === 'Web' ? await getPaymentMethod(data.payment_method_id) : null;
  const requestedProductIds = [...new Set(data.items.map((item) => item.product_id))].sort((a, b) => a - b);

  try {
    // READ COMMITTED menghindari gap lock saat dua permintaan memeriksa kunci yang belum ada.
    return await sequelize.transaction({ isolationLevel: 'READ COMMITTED' }, async (transaction) => {
      const currentAttempt = await getExistingOrder(idempotencyKey, fingerprint, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (currentAttempt) return { order: currentAttempt, created: false };

      const products = new Map();
      for (const productId of requestedProductIds) {
        const product = await Product.findByPk(productId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!product || !product.is_active) {
          throw new PublicOrderError('Satu atau beberapa produk sudah tidak tersedia.', 409);
        }
        const category = product.category_id
          ? await db.Category.findByPk(product.category_id, { transaction })
          : null;
        product.setDataValue('category', category);
        products.set(productId, product);
      }

      const retry = await getExistingOrder(idempotencyKey, fingerprint, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (retry) return { order: retry, created: false };

      const quantityByProduct = new Map();
      for (const item of data.items) {
        quantityByProduct.set(item.product_id, (quantityByProduct.get(item.product_id) || 0) + item.qty);
      }
      for (const [productId, quantity] of quantityByProduct) {
        const product = products.get(productId);
        if (Number(product.stock) < quantity) {
          throw new PublicOrderError(`Stok ${product.name} tidak mencukupi. Perbarui keranjang.`, 409);
        }
      }

      validateDelivery(
        data,
        data.items.map((item) => ({ product: products.get(item.product_id) }))
      );
      const pricedItems = data.items.map((item) => priceItem(products.get(item.product_id), item));
      const subtotalCents = pricedItems.reduce((sum, item) => sum + cents(item.price) * item.qty, 0);
      const shippingCents = shipping ? cents(shipping.cost) : 0;
      const totalCents = subtotalCents + shippingCents;
      const rate = payment?.rate ?? 1;
      const amountDueCents = Math.round(totalCents * rate);

      for (const [productId, quantity] of quantityByProduct) {
        await products.get(productId).update({ stock: Number(products.get(productId).stock) - quantity }, { transaction });
      }

      const order = await PublicOrder.create(
        {
          order_number: generateOrderNumber(),
          idempotency_key: idempotencyKey,
          request_fingerprint: fingerprint,
          customer_name: data.customer_name,
          customer_phone: data.customer_phone,
          delivery_address: data.delivery_address || null,
          delivery_date: data.delivery_date || null,
          delivery_slot: data.delivery_slot || null,
          reservation_expires_at: new Date(Date.now() + RESERVATION_DURATION_MS),
          notes: data.notes || null,
          shipping_option_id: shipping?.id || null,
          shipping_option_name: shipping?.name || null,
          subtotal_price: subtotalCents / 100,
          shipping_cost: shippingCents / 100,
          total_price: totalCents / 100,
          payment_method_id: payment?.id || null,
          payment_method_name: payment?.name || null,
          payment_rate: rate,
          amount_due_now: amountDueCents / 100,
          remaining_amount: (totalCents - amountDueCents) / 100,
          items: pricedItems,
          payment_type: rate < 1 ? 'dp' : 'full',
          channel: data.channel,
          status: 'pending_payment',
        },
        { transaction }
      );
      return { order, created: true };
    });
  } catch (error) {
    const deadlock = error.original?.code === 'ER_LOCK_DEADLOCK';
    if (deadlock || error.name === 'SequelizeUniqueConstraintError') {
      const retried = await getExistingOrder(idempotencyKey, fingerprint);
      if (retried) return { order: retried, created: false };
      if (retries > 0) return createPublicOrder(data, idempotencyKey, retries - 1);
    }
    throw error;
  }
};

const parseItems = (order) => storedJson(order.items, 'rincian pesanan');

const restoreOrderStock = async (order, transaction) => {
  const quantities = new Map();
  for (const item of parseItems(order)) {
    if (!Number.isInteger(item.product_id) || !Number.isInteger(item.qty) || item.qty < 1) {
      throw new PublicOrderError('Data stok pesanan tidak lengkap; hubungi dukungan sebelum membatalkan.', 409);
    }
    quantities.set(item.product_id, (quantities.get(item.product_id) || 0) + item.qty);
  }
  for (const [productId, quantity] of [...quantities.entries()].sort((a, b) => a[0] - b[0])) {
    const product = await Product.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!product) throw new PublicOrderError('Produk pesanan tidak ditemukan; stok belum dapat dikembalikan.', 409);
    await product.update({ stock: Number(product.stock) + quantity }, { transaction });
  }
};

const expirePendingOrder = async (orderId, now = new Date()) =>
  sequelize.transaction(async (transaction) => {
    const order = await PublicOrder.findByPk(orderId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (
      !order ||
      order.status !== 'pending_payment' ||
      !order.reservation_expires_at ||
      new Date(order.reservation_expires_at).getTime() > now.getTime()
    ) {
      return false;
    }

    await restoreOrderStock(order, transaction);
    await order.update({ status: 'cancelled', idempotency_key: null }, { transaction });
    return true;
  });

const recordPayment = async (order, amount, type, actor, t) => {
  const { creditFund, debitFund } = require('./fundService');
  const move = type === 'refund' ? debitFund : creditFund;
  if (amount > 0) await move('capital', amount, 'public_order', order.id, type + ' ' + order.order_number, t);
  const details = order.commerce || {};
  const event = { type, amount, actor, at: new Date().toISOString() };
  return { ...details, payments: [...(details.payments || []), event] };
};

const editPublicOrder = (number, data, actor) => sequelize.transaction(async transaction => {
  const order = await PublicOrder.findOne({
    where: { order_number: number }, transaction, lock: transaction.LOCK.UPDATE,
  });
  if (!order) throw new PublicOrderError('Pesanan tidak ditemukan.', 404);
  if (data.action === 'refund') {
    if (!['confirmed', 'in_production'].includes(order.status) || Number(order.paid_amount) <= 0) {
      throw new PublicOrderError('Tidak ada pembayaran aktif yang dapat dikembalikan.', 409);
    }
    const commerce = await recordPayment(order, Number(order.paid_amount), 'refund', actor, transaction);
    if (data.restock) await restoreOrderStock(order, transaction);
    return order.update({
      commerce: { ...commerce, reason: data.reason, restock: data.restock },
      status: 'cancelled', payment_status: 'refunded', paid_amount: 0, remaining_amount: 0,
    }, { transaction });
  }
  if (order.status !== 'pending_payment' || (order.reservation_expires_at && order.reservation_expires_at <= new Date())) {
    throw new PublicOrderError('Ongkir hanya bisa diubah sebelum pembayaran dan batas waktu.', 409);
  }
  const total = cents(order.total_price) - cents(order.shipping_cost) + cents(data.shipping_cost);
  const due = Math.round(total * Number(order.payment_rate));
  return order.update({
    delivery_address: data.delivery_address, shipping_cost: data.shipping_cost,
    shipping_option_name: data.shipping_option_name, total_price: total / 100,
    amount_due_now: due / 100, remaining_amount: (total - due) / 100,
    commerce: { ...order.commerce, finalized: { actor, at: new Date().toISOString() } },
  }, { transaction });
});

const transitionPublicOrder = async (orderNumber, nextStatus, actor) => {
  const result = await sequelize.transaction(async (transaction) => {
    const order = await PublicOrder.findOne({
      where: { order_number: orderNumber },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!order) throw new PublicOrderError('Pesanan tidak ditemukan.', 404);
    if (order.status === nextStatus) return { order, expired: false };
    if (order.status === 'cancelled') throw new PublicOrderError('Pesanan sudah dibatalkan.', 409);

    if (nextStatus === 'confirmed' && order.status !== 'pending_payment') {
      throw new PublicOrderError('Pembayaran hanya dapat dikonfirmasi saat menunggu pembayaran.', 409);
    }
    if (
      nextStatus === 'confirmed' &&
      order.reservation_expires_at &&
      new Date(order.reservation_expires_at).getTime() <= Date.now()
    ) {
      await restoreOrderStock(order, transaction);
      await order.update({ status: 'cancelled', idempotency_key: null }, { transaction });
      return { order, expired: true };
    }
    if (nextStatus === 'in_production' && order.status !== 'confirmed') {
      throw new PublicOrderError('Pesanan harus dikonfirmasi sebelum mulai dibuat.', 409);
    }
    if (nextStatus === 'completed' && order.status !== 'in_production') {
      throw new PublicOrderError('Pesanan harus sedang dibuat sebelum diselesaikan.', 409);
    }
    if (nextStatus === 'completed' && order.payment_status !== 'paid') {
      throw new PublicOrderError('Selesaikan pembayaran sebelum menandai pesanan selesai.', 409);
    }
    if (nextStatus === 'cancelled') {
      if (order.status !== 'pending_payment') {
        throw new PublicOrderError('Pesanan terkonfirmasi perlu proses refund sebelum dibatalkan.', 409);
      }
      await restoreOrderStock(order, transaction);
    }

    const updates = { status: nextStatus };
    if (nextStatus === 'confirmed') {
      const paidAmount = Number(order.amount_due_now);
      updates.commerce = await recordPayment(order, paidAmount, paidAmount < Number(order.total_price) ? 'dp' : 'lunas', actor, transaction);
      updates.paid_amount = paidAmount;
      updates.payment_status = paidAmount >= Number(order.total_price) ? 'paid' : 'partial';
    }
    await order.update(updates, { transaction });
    return { order, expired: false };
  });
  if (result.expired) {
    throw new PublicOrderError('Batas pembayaran berakhir. Pesanan dibatalkan dan stok dilepas; buat pesanan baru.', 409);
  }
  return result.order;
};

const confirmPayment = (orderNumber, actor) => transitionPublicOrder(orderNumber, 'confirmed', actor);

const confirmRemainingPayment = (orderNumber, actor) =>
  sequelize.transaction(async (transaction) => {
    const order = await PublicOrder.findOne({
      where: { order_number: orderNumber },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!order) throw new PublicOrderError('Pesanan tidak ditemukan.', 404);
    if (!['confirmed', 'in_production'].includes(order.status) || order.payment_status !== 'partial') {
      throw new PublicOrderError('Pesanan tidak memiliki sisa pembayaran yang dapat dikonfirmasi.', 409);
    }
    await order.update(
      { commerce: await recordPayment(order, Number(order.remaining_amount), 'pelunasan', actor, transaction),
        paid_amount: order.total_price, remaining_amount: 0, payment_status: 'paid' },
      { transaction }
    );
    return order;
  });

module.exports = {
  PublicOrderError,
  editPublicOrder,
  createPublicOrder,
  confirmPayment,
  confirmRemainingPayment,
  expirePendingOrder,
  transitionPublicOrder,
};
