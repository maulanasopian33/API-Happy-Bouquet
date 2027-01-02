const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const db = require('../src/models');
const publicOrderService = require('../src/services/publicOrderService');
const orderService = require('../src/services/orderService');

let product;
let productSequence = 0;

const nextDeliveryDate = () =>
  new Date(Date.now() + 7 * 3600000 + 86400000).toISOString().slice(0, 10);

beforeEach(async () => {
  await db.sequelize.sync({ force: false });
  await db.FundAccount.findOrCreate({ where: { fund_type: 'capital' }, defaults: { name: 'Modal', balance: 0 } });
  await db.Invoice.destroy({ where: {}, truncate: true });
  await db.PublicOrder.destroy({ where: {} });
  await db.StoreSetting.destroy({ where: { key: 'site_status' } });
  await db.StoreSetting.upsert({
    key: 'shipping_options',
    value: JSON.stringify([{ id: 1, name: 'Kurir standar', cost: 15000, is_active: true }]),
  });
  await db.StoreSetting.upsert({
    key: 'payment_methods_config',
    value: JSON.stringify([{ id: 'dp_50', name: 'DP 50%', rate: 0.5, is_active: true }]),
  });
  productSequence += 1;
  product = await db.Product.create({
    name: 'Buket Mawar Test',
    slug: `public-order-test-${Date.now()}-${productSequence}`,
    price: 350000,
    is_active: true,
    stock: 5,
    type: 'ready',
  });
});

afterAll(async () => {
  await db.sequelize.close();
});

const validPayload = (overrides = {}) => ({
  idempotency_key: 'public-order-idempotency-0001',
  channel: 'Web',
  customer_name: 'Budi Santoso',
  customer_phone: '081234567890',
  delivery_address: 'Jl. Melati No. 5',
  delivery_date: nextDeliveryDate(),
  delivery_slot: 'Pagi (09.00–12.00)',
  shipping_option_id: 1,
  payment_method_id: 'dp_50',
  items: [{ product_id: product.id, qty: 1 }],
  payment_type: 'full',
  ...overrides,
});

describe('POST /api/orders/public', () => {
  it('mengizinkan preflight CORS untuk header idempotensi checkout', async () => {
    const res = await request(app)
      .options('/api/orders/public')
      .set('Origin', 'https://happybouquet.web.id')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,idempotency-key,x-requested-with');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-headers']).toContain('Idempotency-Key');
    expect(res.headers['access-control-allow-headers']).toContain('X-Requested-With');
  });

  it('membuat pesanan dengan harga produk, ongkir, dan nominal DP dari server', async () => {
    const res = await request(app).post('/api/orders/public').send(validPayload());

    expect(res.status).toBe(201);
    expect(res.body.data.order_number).toMatch(/^HB-\d{6}-\d{4}$/);
    expect(Date.parse(res.body.data.reservation_expires_at)).toBeGreaterThan(Date.now());
    expect(res.body.data.subtotal_price).toBe(350000);
    expect(res.body.data.shipping_cost).toBe(15000);
    expect(res.body.data.total_price).toBe(365000);
    expect(res.body.data.amount_due_now).toBe(182500);
    expect(res.body.data.remaining_amount).toBe(182500);
    expect(res.body.data.payment_status).toBe('unpaid');
    expect(res.body.data.items[0]).toMatchObject({
      product_id: product.id,
      name: product.name,
      qty: 1,
      price: 350000,
    });
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);
  });

  it('menolak nama kosong dan keranjang kosong', async () => {
    const invalidName = await request(app).post('/api/orders/public').send(validPayload({ customer_name: '' }));
    const emptyItems = await request(app).post('/api/orders/public').send(validPayload({ items: [] }));

    expect(invalidName.status).toBe(422);
    expect(emptyItems.status).toBe(422);
  });

  it('mengabaikan nama/harga item dari klien dan menghitung modifier varian dari katalog', async () => {
    await product.update({
      variants: { sizes: [{ name: 'Besar', priceModifier: 50000 }] },
    });
    const res = await request(app).post('/api/orders/public').send(validPayload({
      items: [{ product_id: product.id, qty: 1, variants: { 'Ukuran buket': 'Besar' }, name: 'Harga palsu', price: 1 }],
      idempotency_key: 'public-order-idempotency-0002',
    }));

    expect(res.status).toBe(201);
    expect(res.body.data.items[0].name).toBe(product.name);
    expect(res.body.data.items[0].price).toBe(400000);
    expect(res.body.data.subtotal_price).toBe(400000);
  });

  it('menolak stok kurang termasuk kuantitas lintas baris', async () => {
    const res = await request(app).post('/api/orders/public').send(validPayload({
      items: [
        { product_id: product.id, qty: 3 },
        { product_id: product.id, qty: 3 },
      ],
    }));

    expect(res.status).toBe(409);
    expect((await db.Product.findByPk(product.id)).stock).toBe(5);
  });

  it('mengembalikan pesanan sama pada retry dan tidak mengurangi stok dua kali', async () => {
    const payload = validPayload();
    const [first, retry] = await Promise.all([
      request(app).post('/api/orders/public').send(payload),
      request(app).post('/api/orders/public').send(payload),
    ]);
    const created = [first, retry].find((response) => response.status === 201);
    const replay = [first, retry].find((response) => response.status === 200);

    expect([first.status, retry.status].sort()).toEqual([200, 201]);
    expect(replay.body.data.order_number).toBe(created.body.data.order_number);
    expect(replay.body.data.idempotent_replay).toBe(true);
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);
  });

  it('menolak pemakaian idempotency key yang sama untuk payload berbeda', async () => {
    const payload = validPayload();
    await request(app).post('/api/orders/public').send(payload);
    const retry = await request(app).post('/api/orders/public').send({
      ...payload,
      customer_name: 'Nama berbeda',
    });

    expect(retry.status).toBe(409);
  });

  it('mengembalikan stok tepat satu kali saat pesanan dibatalkan', async () => {
    const created = await publicOrderService.createPublicOrder(validPayload(), 'public-order-idempotency-0003');
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);

    await publicOrderService.transitionPublicOrder(created.order.order_number, 'cancelled');
    await publicOrderService.transitionPublicOrder(created.order.order_number, 'cancelled');

    expect((await db.Product.findByPk(product.id)).stock).toBe(5);
  });

  it('membatalkan reservasi kedaluwarsa tepat satu kali dan mengizinkan checkout ulang', async () => {
    const payload = validPayload({ idempotency_key: 'public-order-idempotency-0005' });
    const created = await publicOrderService.createPublicOrder(payload, payload.idempotency_key);
    await created.order.update({ reservation_expires_at: new Date(Date.now() - 1000) });

    expect(await publicOrderService.expirePendingOrder(created.order.id)).toBe(true);
    expect(await publicOrderService.expirePendingOrder(created.order.id)).toBe(false);
    expect((await db.Product.findByPk(product.id)).stock).toBe(5);
    expect((await db.PublicOrder.findByPk(created.order.id)).idempotency_key).toBeNull();

    const replacement = await publicOrderService.createPublicOrder(payload, payload.idempotency_key);
    expect(replacement.created).toBe(true);
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);
  });

  it('tidak melepas stok untuk pesanan yang telah dikonfirmasi', async () => {
    const created = await publicOrderService.createPublicOrder(
      validPayload({ idempotency_key: 'public-order-idempotency-0006' }),
      'public-order-idempotency-0006'
    );
    await publicOrderService.confirmPayment(created.order.order_number);
    await created.order.update({ reservation_expires_at: new Date(Date.now() - 1000) });

    expect(await publicOrderService.expirePendingOrder(created.order.id)).toBe(false);
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);
  });

  it('menolak konfirmasi yang terlambat dan melepas reservasi tepat satu kali', async () => {
    const created = await publicOrderService.createPublicOrder(
      validPayload({ idempotency_key: 'public-order-idempotency-0007' }),
      'public-order-idempotency-0007'
    );
    await created.order.update({ reservation_expires_at: new Date(Date.now() - 1000) });

    await expect(publicOrderService.confirmPayment(created.order.order_number)).rejects.toMatchObject({
      statusCode: 409,
    });
    const expired = await db.PublicOrder.findByPk(created.order.id);
    expect(expired.status).toBe('cancelled');
    expect(expired.idempotency_key).toBeNull();
    expect((await db.Product.findByPk(product.id)).stock).toBe(5);
  });

  it('mengganti reservasi kedaluwarsa saat pelanggan mengulang checkout sebelum worker berjalan', async () => {
    const payload = validPayload({ idempotency_key: 'public-order-idempotency-0008' });
    const created = await publicOrderService.createPublicOrder(payload, payload.idempotency_key);
    await created.order.update({ reservation_expires_at: new Date(Date.now() - 1000) });

    const retry = await publicOrderService.createPublicOrder(payload, payload.idempotency_key);

    expect(retry.created).toBe(true);
    expect((await db.PublicOrder.findByPk(created.order.id)).status).toBe('cancelled');
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);
  });

  it('menegakkan urutan konfirmasi, produksi, dan selesai serta menolak pembatalan setelah pembayaran', async () => {
    const created = await publicOrderService.createPublicOrder(validPayload(), 'public-order-idempotency-0004');
    const publicDetail = await orderService.getOrderById(created.order.order_number);
    expect(publicDetail.is_public).toBe(true);
    expect(publicDetail.id).toBe(created.order.order_number);

    await expect(publicOrderService.transitionPublicOrder(created.order.order_number, 'in_production'))
      .rejects.toMatchObject({ statusCode: 409 });
    await orderService.confirmPayment(created.order.order_number);
    expect((await db.PublicOrder.findByPk(created.order.id)).payment_status).toBe('partial');
    await expect(publicOrderService.transitionPublicOrder(created.order.order_number, 'cancelled'))
      .rejects.toMatchObject({ statusCode: 409 });
    await orderService.updateOrderStatus(created.order.order_number, 'in_production');
    await expect(publicOrderService.transitionPublicOrder(created.order.order_number, 'completed'))
      .rejects.toMatchObject({ statusCode: 409 });
    await orderService.confirmRemainingPayment(created.order.order_number);
    await orderService.updateOrderStatus(created.order.order_number, 'completed');

    const completedOrder = await db.PublicOrder.findByPk(created.order.id);
    expect(completedOrder.status).toBe('completed');
    expect(completedOrder.payment_status).toBe('paid');
    expect(Number(completedOrder.paid_amount)).toBe(365000);
    expect((await db.Product.findByPk(product.id)).stock).toBe(4);
  });

  it('melacak order manual hanya setelah email pelanggan diverifikasi', async () => {
    const customer = await db.User.create({
      name: 'Pelanggan Manual',
      email: `manual-${Date.now()}@test.com`,
      password: 'password',
      role: 'customer',
      phone: '081234567890',
      address: 'Alamat privat',
    });
    const orderCode = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Date.now()).slice(-6)}`;
    await db.Order.create({
      order_code: orderCode,
      customer_id: customer.id,
      product_id: product.id,
      quantity: 2,
      total_price: 700000,
      status: 'in_production',
      payment_status: 'paid',
    });

    const withoutEmail = await request(app).get(`/api/orders/track/${orderCode}`);
    const mismatchedEmail = await request(app).post(`/api/orders/track/${orderCode}`)
      .send({ email: 'salah@example.com' });
    const verified = await request(app).post(`/api/orders/track/${orderCode}`)
      .send({ email: customer.email.toUpperCase() });

    expect(withoutEmail.status).toBe(404);
    expect(mismatchedEmail.status).toBe(404);
    expect(verified.status).toBe(200);
    expect(verified.body.data).toMatchObject({
      order_number: orderCode,
      status: 'in_production',
      payment_status: 'paid',
      items: [{ name: product.name, qty: 2 }],
    });
    expect(verified.body.data.customer_name).toBe('Pel***');
    expect(verified.body.data).not.toHaveProperty('customer_email');
    expect(verified.body.data).not.toHaveProperty('customer_phone');
    expect(verified.body.data).not.toHaveProperty('delivery_address');
    expect(verified.body.data).not.toHaveProperty('total_price');
  });
});

describe('GET /api/orders/track/:orderNumber', () => {
  it('404 jika format atau nomor pesanan salah', async () => {
    const invalidFormat = await request(app).get('/api/orders/track/INVALID-123');
    const missingOrder = await request(app).get('/api/orders/track/HB-010101-9999');

    expect(invalidFormat.status).toBe(404);
    expect(missingOrder.status).toBe(404);
  });

  it('menampilkan status dan item tanpa mengekspos harga, kontak, atau alamat', async () => {
    await db.PublicOrder.create({
      order_number: 'HB-010125-1234',
      customer_name: 'Siti Rahayu',
      customer_phone: '082111222333',
      delivery_address: 'Alamat pribadi',
      items: [{ product_id: product.id, name: 'Buket Tulip', qty: 2, price: 200000 }],
      total_price: 400000,
      subtotal_price: 400000,
      channel: 'Web',
      status: 'confirmed',
    });

    const res = await request(app).get('/api/orders/track/HB-010125-1234');

    expect(res.status).toBe(200);
    expect(res.body.data.customer_name).toBe('Sit***');
    expect(res.body.data.items[0].price).toBeUndefined();
    expect(res.body.data.items[0].name).toBe('Buket Tulip');
    expect(res.body.data.customer_phone).toBeUndefined();
    expect(res.body.data.delivery_address).toBeUndefined();
  });

  it('menandai pesanan yang dibatalkan otomatis karena reservasi kedaluwarsa', async () => {
    const created = await publicOrderService.createPublicOrder(
      validPayload({ idempotency_key: 'public-order-idempotency-0009' }),
      'public-order-idempotency-0009'
    );
    await created.order.update({ reservation_expires_at: new Date(Date.now() - 1000) });
    await publicOrderService.expirePendingOrder(created.order.id);

    const res = await request(app).get('/api/orders/track/' + created.order.order_number);

    expect(res.status).toBe(200);
    expect(res.body.data.expired).toBe(true);
    expect(res.body.data.cancelled).toBe(true);
  });
});

it('menerima kurir bertipe timestamp dan memisahkan halaman order publik dengan tepat', async () => {
  const id = 1798656254123;
  await db.StoreSetting.upsert({ key: 'shipping_options', value: JSON.stringify([{ id, name: 'Kurir baru', cost: 11000 }]) });
  for (const key of ['kurir-uji-00000001','kurir-uji-00000002']) {
    const result = await publicOrderService.createPublicOrder(validPayload({ shipping_option_id: id }), key);
    expect(Number(result.order.shipping_option_id)).toBe(id);
  }
  const first = await orderService.getAllOrders(1, 1, null, {channel:'Web'});
  const second = await orderService.getAllOrders(2, 1, null, {channel:'Web'});
  expect(first.total).toBe(2);
  expect(first.orders[0].id).not.toBe(second.orders[0].id);
});

it('mencatat kas satu kali per pembayaran dan membalikkan kas saat refund', async () => {
  const { order } = await publicOrderService.createPublicOrder(validPayload(), 'jurnal-1234567890123');
  const number = order.order_number;
  const capital = await db.FundAccount.findOne({ where: { fund_type: 'capital' } });
  const before = Number(capital.balance);
  await publicOrderService.editPublicOrder(number, { action: 'fulfillment', shipping_option_name: 'Motor',
    shipping_cost: 10000, delivery_address: 'Jl. Mawar' }, 9);
  await Promise.all([1, 2].map(() => publicOrderService.confirmPayment(number, 9)));
  expect(Number((await capital.reload()).balance)).toBe(before + 180000);
  await publicOrderService.confirmRemainingPayment(number, 8);
  expect(Number((await capital.reload()).balance)).toBe(before + 360000);
  const refund = () => publicOrderService.editPublicOrder(number, { action: 'refund', reason: 'Salah alamat', restock: true }, 7);
  await refund();
  await expect(refund()).rejects.toMatchObject({ statusCode: 409 });
  expect(Number((await capital.reload()).balance)).toBe(before);
  expect((await product.reload()).stock).toBe(5);
  expect((await order.reload()).commerce.payments.map(p => p.actor)).toEqual([9, 8, 7]);
});

it('estimasi tidak mengunci stok dan harga baru wajib ditinjau, termasuk opsi dengan koma', async () => {
  await product.update({ variants: { addons: [{ id:'k1', name:'Pita, kecil', price:5000 }] } });
  const data = validPayload({ items:[{product_id:product.id, qty:1, option_ids:{addons:['k1']}}] });
  const { body, status } = await request(app).post('/api/orders/quote').send(data);
  expect(status).toBe(200);
  expect(body.data.total_price).toBe(370000);
  expect(await db.PublicOrder.count()).toBe(0);
  await product.update({price:400000});
  await expect(publicOrderService.createPublicOrder({ ...data, quote_version:body.data.version }, 'test-quote-123456789'))
    .rejects.toMatchObject({statusCode:409});
  expect((await product.reload()).stock).toBe(5);
});

it('mengamankan slot terakhir untuk satu pembeli, membuka kuota setelah batal dan menyaring bukti', async () => {
  await db.StoreSetting.upsert({key:'delivery_rules',value:JSON.stringify({capacity:[1,0,0]})});
  try {
    const create = n => publicOrderService.createPublicOrder(validPayload(), 'slot-check-1234567'+n);
    const results = await Promise.allSettled([create(1), create(2)]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    const order = results.find(r=>r.status==='fulfilled').value.order;
    const url = '/api/orders/track/'+order.order_number;
    expect((await request(app).get(url)).body.data.total_price).toBeUndefined();
    expect((await request(app).post(url).send({token:'salah'})).status).toBe(403);
    expect((await request(app).post(url).send({token:order.commerce.token})).body.data.total_price).toBe(365000);
    await publicOrderService.transitionPublicOrder(order.order_number,'cancelled');
    await create(3);
  } finally { await db.StoreSetting.destroy({where:{key:'delivery_rules'}}); }
});

it('hanya menerbitkan ulasan terverifikasi setelah moderasi, tanpa identitas pelanggan', async () => {
  const {order} = await publicOrderService.createPublicOrder(validPayload(),'test-review-123456789');
  const input = {number:order.order_number,token:order.commerce.token,product_id:product.id,rating:4,comment:'Bunga segar'};
  const send = body=>request(app).post('/api/reviews').send(body);
  expect((await send(input)).status).toBe(403);
  await order.update({status:'completed',payment_status:'paid'});
  expect((await send({...input,token:'0'.repeat(64)})).status).toBe(403);
  expect((await send(input)).status).toBe(201);
  expect((await send(input)).status).toBe(409);
  const read = async ()=> (await request(app).get('/api/products/slug/'+product.slug)).body.data;
  expect((await read()).reviews).toEqual([]);
  const review = await db.ProductReview.findOne({where:{product_id:product.id}});
  await require('../src/services/reviewService').moderate(review.id,'published',1);
  const actual = await read();
  expect(actual.reviews[0].comment).toBe('Bunga segar');
  expect(actual.reviews[0].public_order_id).toBeUndefined();
  expect(actual.review_count).toBe(1);
  expect(Number(actual.rating)).toBe(4);
});

it('mengantrekan satu pengingat untuk admin saja, menyimpan biaya produksi dan menolak tanpa izin', async () => {
  const {queueReminders} = require('../src/services/orderAlerts');
  const admin = await db.User.create({name:'Admin',email:'reminder-'+Date.now()+'@example.test',password:'dummy',role:'admin'});
  await db.ProductCostTemplate.create({product_id:product.id,name:'Kertas',cost_type:'material',amount:2000});
  const create = async consent => {
    const {order} = await publicOrderService.createPublicOrder(validPayload({reminders:consent}),'reminder-'+consent+'-123456789');
    await order.update({reservation_expires_at:new Date(Date.now()+1800000)});
    return order;
  };
  const yes = await create(true), no = await create(false);
  await Promise.all([queueReminders(),queueReminders()]);
  const logs = await db.NotificationLog.findAll({where:{user_id:admin.id,template_code:'public_order_reminder'}});
  expect(logs).toHaveLength(1);
  expect(logs[0].body).toContain(yes.order_number);
  expect((await no.reload()).commerce.reminder_queued).toBeUndefined();
  expect((await orderService.getOrderById(yes.order_number)).costItems[0].total).toBe(2000);
  await publicOrderService.editPublicOrder(yes.order_number,{action:'reminded'},admin.id);
  await expect(publicOrderService.editPublicOrder(no.order_number,{action:'reminded'},admin.id)).rejects.toMatchObject({statusCode:409});
});

it('menyamakan estimasi, pesanan, DP dan invoice saat memakai promo', async () => {
  const promo = await db.Promo.create({
    id:'promo-'+Date.now(), code:'UJIDP'+Date.now(), name:'Uji potongan',type:'percentage',value:10,
    minOrderAmount:100000,startDate:new Date(Date.now()-60000),endDate:new Date(Date.now()+60000),status:'active',
  });
  const payload = validPayload({promo_code:promo.code});
  const quote = await publicOrderService.quote(payload);
  expect(quote).toMatchObject({subtotal_price:350000, discount:35000, total_price:330000, amount_due_now:165000});
  const {order} = await publicOrderService.createPublicOrder({...payload,quote_version:quote.version}, 'promo-invoice-123456');
  const generate = () => require('../src/services/invoiceService').createInvoice(order.order_number);
  const invoice = await generate();
  expect(Number(invoice.total_amount)).toBe(quote.total_price);
  await publicOrderService.confirmPayment(order.order_number,1);
  expect((await generate()).payment_status).toBe('partial');
  await publicOrderService.editPublicOrder(order.order_number,{action:'refund',reason:'Kesepakatan pembeli',restock:true},1);
  expect((await generate()).payment_status).toBe('refunded');
});

it('membatasi, mencadangkan dan mengembalikan stok per ukuran',async()=>{
  await product.update({variants:{individual:true,sizes:[{id:'s',name:'Kecil',stock:1},{id:'m',name:'Sedang',stock:4}]}});
  const item={product_id:product.id,qty:1,option_ids:{size:'s'}};
  await expect(publicOrderService.createPublicOrder(validPayload({items:[item,item]}),'stok-ukuran-tidak-cukup')).rejects.toMatchObject({statusCode:409});
  const {order}=await publicOrderService.createPublicOrder(validPayload({items:[item]}),'stok-ukuran-reservasi');
  expect((await product.reload()).variants.sizes[0].stock).toBe(0);
  await publicOrderService.transitionPublicOrder(order.order_number,'cancelled');
  expect((await product.reload()).variants.sizes[0].stock).toBe(1);
  expect(product.stock).toBe(5);
});

it('menghitung pilihan toko tanpa menebak isi dari nama kategori', async () => {
  await product.update({ variants: {
    sizes: [{ id:'s', name:'10 Tangkai Mawar', priceModifier:15000 }],
    wrappings: [{ id:'w', name:'Merah' }],
    addons: [{ id:'x', name:'Vas', price:25000 }],
  } });
  const items = [{ product_id:product.id, qty:1, option_ids:{ size:'s', wrapping:'w', addons:['x'] } }];
  const quote = await publicOrderService.quote(validPayload({ items }));
  expect(quote.subtotal_price).toBe(390000);
  const catalog = await request(app).get('/api/products?active=true&limit=10&ids=' + product.id + '&min=365000').expect(200);
  expect(catalog.body.data.rows).toHaveLength(1);
});

it('mengikat rekening aktif pada harga, bukti pembeli dan invoice yang sama dengan panel', async () => {
  const account = {bank_name:'Bank Uji', account_number:'0012 3405', account_holder:'Toko Uji'};
  const banks = rows => db.StoreSetting.upsert({key:'store_bank_accounts', value:JSON.stringify(rows)});
  await banks([account, {...account, account_number:'99999', is_active:false}, {...account, account_holder:''}]);
  await db.StoreSetting.upsert({key:'payment_methods_config', value:JSON.stringify([
    {id:'dp_50',name:'Bank Transfer',rate:.5}, {id:'tunai',name:'COD',rate:1,kind:'cod'},
  ])});
  const data = validPayload();
  const estimate = await request(app).post('/api/orders/quote').send(data).expect(200);
  expect(estimate.headers['cache-control']).toBe('no-store');
  const {transfer_accounts:accounts,version} = estimate.body.data;
  expect(accounts).toHaveLength(1);
  expect(accounts[0]).toMatchObject({...account, account_number:'00123405'});
  expect((await publicOrderService.quote({...data,payment_method_id:'tunai'})).transfer_accounts).toBeUndefined();
  await db.StoreSetting.upsert({key:'payment_methods_config', value:JSON.stringify([
    {id:'dp_50',name:'Bank Transfer',rate:.5}, {id:'tunai',name:'COD',rate:0,kind:'cod'},
  ])});
  expect(await publicOrderService.quote({...data,payment_method_id:'tunai'})).toMatchObject({
    payment_kind:'cod', amount_due_now:0, remaining_amount:365000,
  });
  await db.StoreSetting.upsert({key:'payment_methods_config', value:JSON.stringify([
    {id:'dp_50',name:'Bank Transfer',rate:.5}, {id:'tunai',name:'COD',rate:1,kind:'cod'},
  ])});
  await expect(publicOrderService.createPublicOrder(data,'no-selected-bank-1234')).rejects.toMatchObject({statusCode:422});
  await expect(publicOrderService.createPublicOrder({...data,bank_id:'0'.repeat(64)},'bad-selected-bank-123')).rejects.toMatchObject({statusCode:409});
  const payload = {...data,bank_id:accounts[0].id,quote_version:version,notes:'Catatan pengiriman bunga'};
  const response = await request(app).post('/api/orders/public').send(payload).expect(201);
  const {order_number:number,token} = response.body.data;
  expect((await db.PublicOrder.findOne({where:{order_number:number}})).notes).toBe('Catatan pengiriman bunga');
  const url = '/api/orders/track/' + number;
  const track = async () => (await request(app).post(url).send({token}).expect(200)).body.data;
  const anonymous = (await request(app).get(url).expect(200)).body.data;
  expect(anonymous.bank_account).toBeUndefined();
  expect(anonymous.invoice_number).toBeUndefined();
  expect(anonymous.customer_name).toContain('***');
  expect(anonymous.items[0].price).toBeUndefined();
  await request(app).post(url).send({token:'tidak-cocok'}).expect(403);
  const result = await track();
  expect(result).toMatchObject({payable_amount:182500, bank_account:accounts[0], subtotal_price:350000});
  expect(result.customer_name).toBe('Budi Santoso');
  expect(result.items[0].price).toBe(350000);
  const invoice = await require('../src/services/invoiceService').createInvoice(number);
  expect(result.invoice_number).toBe(invoice.invoice_number);
  await publicOrderService.confirmPayment(number,1);
  expect(await track()).toMatchObject({payment_status:'partial',payable_amount:182500,bank_account:accounts[0]});
  await banks([{...account,account_number:'12345678'}]);
  expect((await track()).bank_account).toBeUndefined();
  await expect(publicOrderService.createPublicOrder(payload,'bank-has-changed-123')).rejects.toMatchObject({statusCode:409});
  await banks([account]);
  await publicOrderService.confirmRemainingPayment(number,1);
  const paid = await track();
  expect(paid.payable_amount).toBe(0);
  expect(paid.bank_account).toBeUndefined();
  await banks([]);
});

it('tidak menawarkan transfer saat reservasi habis atau pesanan dibatalkan',async()=>{
  const order = {status:'pending_payment', payment_status:'unpaid', amount_due_now:10000,
    commerce:{payment_kind:'transfer'},channel:'Web',reservation_expires_at:new Date(Date.now()-5000)};
  for (const status of ['pending_payment','cancelled']) {
    const data = await publicOrderService.paymentDetails({...order,status});
    expect(data.payable_amount).toBe(0);
    expect(data.bank_account).toBeUndefined();
  }
});

it('membatasi detail dan konfirmasi pembayaran ke admin serta mencatat aktor secara idempoten', async () => {
  const { order } = await publicOrderService.createPublicOrder(
    validPayload({ idempotency_key: 'readiness-auth-1234567890' }),
    'readiness-auth-1234567890'
  );
  const suffix = Date.now();
  const customer = await db.User.create({
    name: 'Customer Readiness',
    email: `customer-readiness-${suffix}@example.test`,
    password: 'dummy',
    role: 'customer',
  });
  const admin = await db.User.create({
    name: 'Admin Readiness',
    email: `admin-readiness-${suffix}@example.test`,
    password: 'dummy',
    role: 'admin',
  });
  const tokenFor = (user) => jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const detailPath = `/api/orders/${order.order_number}`;
  const confirmPath = `${detailPath}/confirm-payment`;

  await request(app).get(detailPath).expect(401);
  await request(app).patch(confirmPath)
    .set('Authorization', `Bearer ${tokenFor(customer)}`)
    .expect(403);

  const auth = { Authorization: `Bearer ${tokenFor(admin)}` };
  await request(app).get(detailPath).set(auth).expect(200);
  await request(app).patch(confirmPath).set(auth).expect(200);
  await request(app).patch(confirmPath).set(auth).expect(200);

  const detail = await orderService.getOrderById(order.order_number);
  const paymentEvents = detail.payments.filter((payment) => payment.type === 'dp');
  expect(paymentEvents).toHaveLength(1);
  expect(paymentEvents[0]).toMatchObject({ actor: admin.id, amount: Number(order.amount_due_now) });
  expect(Date.parse(paymentEvents[0].at)).not.toBeNaN();
});

it('mengirim timestamp server dan jumlah kumulatif refund pada detail admin', async () => {
  const { order } = await publicOrderService.createPublicOrder(
    validPayload({ idempotency_key: 'readiness-refund-1234567890' }),
    'readiness-refund-1234567890'
  );
  await publicOrderService.confirmPayment(order.order_number, 12);
  await publicOrderService.editPublicOrder(order.order_number, {
    action: 'refund',
    reason: 'Permintaan pembeli',
    restock: true,
  }, 13);

  const detail = await orderService.getOrderById(order.order_number);
  expect(detail.updatedAt).toBeInstanceOf(Date);
  expect(detail.refund_amount).toBe(Number(order.amount_due_now));
  expect(detail.payment_status).toBe('refunded');
  expect(Number(detail.paid_amount)).toBe(0);
});
