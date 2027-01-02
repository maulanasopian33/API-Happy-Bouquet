const request = require('supertest');
const app = require('../src/app');
const db = require('../src/models');
const bcrypt = require('bcryptjs');

describe('Store Settings API — GET/PUT /api/settings', () => {
  let adminToken;

  beforeAll(async () => {
    await db.sequelize.sync({ force: true });
    await db.User.create({
      name: 'Admin Settings',
      email: 'admin@settings.test',
      password: await bcrypt.hash('password123', 10),
      role: 'admin',
    });
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'admin@settings.test',
      password: 'password123',
    });
    adminToken = loginRes.body.data.token;
  });

  it('menyimpan SEO per target, melarang URL eksternal, lalu kembali ke bawaan', async () => {
    const url = '/api/admin/seo/page/shipping';
    const auth = 'Bearer ' + adminToken;
    expect((await request(app).put(url).send({title:'X'})).status).toBe(401);
    for (const value of ['//luar.test','/../keluar','https://luar.test']) {
      expect((await request(app).put(url).set('Authorization',auth).send({canonical_path:value})).status).toBe(422);
    }
    expect((await request(app).put('/api/admin/seo/page/checkout').set('Authorization',auth).send({index_policy:'index'})).status).toBe(422);
    expect((await request(app).put(url).set('Authorization',auth).send({title:'Kirim hadiah'})).status).toBe(200);
    const settings = async () => (await request(app).get('/api/settings')).body.data;
    expect((await settings()).page_seo.shipping.title).toBe('Kirim hadiah');
    expect((await settings()).page_seo.shipping.updated_by).toBeUndefined();
    await request(app).delete(url).set('Authorization',auth);
    expect((await settings()).page_seo.shipping).toBeUndefined();
    await db.StoreSetting.upsert({key:'store_bank_accounts',value:'[{"bank_name":"Tes","account_number":"rahasia"}]'});
    expect((await settings()).store_bank_accounts).not.toContain('rahasia');
  });

  it('memfilter harga pilihan pertama dan mempertahankan riwayat slug', async () => {
    const service = require('../src/services/productService');
    const p = await service.createProduct({name:'Tes Harga',price:100000,variants:{sizes:[{name:'Besar',priceModifier:25000}]}});
    const res = await request(app).get('/api/products?page=1&limit=1&min=124000&sort=desc');
    expect(res.status).toBe(200);
    expect(res.body.data.rows[0].id).toBe(p.id);
    await service.updateProduct(p.id,{name:'Nama baru'});
    expect((await p.reload()).slug).toBe('tes-harga');
    await service.updateProduct(p.id,{slug:'produk-baru'});
    expect((await service.getProductBySlug('tes-harga')).slug).toBe('produk-baru');
  });

  it('mengembalikan nol saat tidak ada kunjungan atau pembayaran',async () => {
    for (const kind of ['traffic','conversion','performance']) {
      const res = await request(app).get('/api/analytics/'+kind).set('Authorization','Bearer '+adminToken);
      expect(res.status).toBe(200);
      if (kind === 'traffic') expect(res.body.data.summary.total_sessions).toBe(0);
      if (kind === 'conversion') {
        expect(res.body.data.summary.total_conversions).toBe(0);
        expect(res.body.data.funnel.every(s=>s.count===0)).toBe(true);
      }
    }
  });

  it('memvalidasi jadwal, zona pickup dan tanggal kebijakan di panel',async () => {
    const update = body => request(app).put('/api/settings').set('Authorization','Bearer '+adminToken).send(body);
    const profile = {schedule:[{day:'Monday',opens:'09:00',closes:'17:00'}]};
    expect((await update({seo_profile:JSON.stringify(profile),policy_dates:JSON.stringify({returns:'2026-12-31'})})).status).toBe(200);
    expect((await update({policy_dates:JSON.stringify({shipping:'2027-02-31'})})).status).toBe(422);
    expect((await update({seo_profile:JSON.stringify({latitude:91})})).status).toBe(422);
    expect((await update({shipping_options:JSON.stringify([{id:1,name:'Toko',cost:10000,pickup:true}])})).status).toBe(422);
  });

  it('memvalidasi daftar FAQ dan bagian privasi serta menerima teks privasi lama', async () => {
    const update = body => request(app).put('/api/settings').set('Authorization', 'Bearer ' + adminToken).send(body);
    const faq = JSON.stringify([{ q: 'Kapan dikirim?', a: 'Mulai besok.' }]);
    const privacy = JSON.stringify([{ title: 'Data', content: 'Data pesanan dipakai untuk pengiriman.' }]);

    expect((await update({ store_faqs: faq })).status).toBe(200);
    expect((await update({ store_faqs: '[]' })).status).toBe(200);
    expect((await update({ store_faqs: '[{"q":" ","a":"Jawaban"}]' })).status).toBe(422);
    expect((await update({ store_faqs: 'bukan-json' })).status).toBe(422);
    expect((await update({ page_privacy_content: privacy })).status).toBe(200);
    expect((await update({ page_privacy_content: 'Kebijakan privasi versi lama.' })).status).toBe(200);
    expect((await update({ page_privacy_content: '[{"title":"Data","content":" "}]' })).status).toBe(422);
    expect((await update({ page_privacy_content: '[]' })).status).toBe(200);
  });

  afterAll(async () => {
    await db.sequelize.close();
  });

  it('menyimpan isi dan tanggal per kebijakan tanpa menimpa halaman lain', async () => {
    const update = body => request(app).put('/api/settings').set('Authorization', 'Bearer ' + adminToken).send(body).expect(200);
    const read = async () => (await request(app).get('/api/settings').expect(200)).body.data;
    const initial = await read();
    for (const page of ['shipping', 'returns', 'terms']) {
      expect(JSON.parse(initial['page_' + page + '_content'])[0].content).toBeTruthy();
    }
    const sections = JSON.stringify([{ title: 'Kapan?', content: 'Besok.' }, { content: 'Sore.' }]);
    await update({ page_shipping_content: sections, policy_dates: '{"shipping":"2027-03-01"}' });
    await update({ page_returns_content: '[]', policy_dates: '{"returns":"2027-03-02"}' });
    await update({ page_terms_content: 'Isi lama.' });
    const saved = await read();
    const admin = await request(app).get('/api/settings/admin').set('Authorization', 'Bearer ' + adminToken).expect(200);
    expect(saved.policy_templates).toBeUndefined();
    expect(admin.body.data.policy_templates.page_terms_content).toBe(initial.page_terms_content);
    expect(admin.body.data.page_terms_content).toBe('Isi lama.');
    expect(saved).toMatchObject({ page_shipping_content: sections, page_returns_content: '[]', page_terms_content: 'Isi lama.' });
    expect(JSON.parse(saved.policy_dates)).toMatchObject({ shipping: '2027-03-01', returns: '2027-03-02' });
    await update({ policy_dates: '{"shipping":null}' });
    const dates = JSON.parse((await read()).policy_dates);
    expect(dates.shipping).toBeUndefined();
    expect(dates.returns).toBe('2027-03-02');
  });

  it('GET publik mengembalikan objek settings tanpa auth', async () => {
    const res = await request(app).get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe(true);
    expect(typeof res.body.data).toBe('object');
    expect(res.body.data).not.toBeNull();
  });

  it('PUT tanpa token ditolak 401', async () => {
    const res = await request(app).put('/api/settings').send({ brand_name: 'Hacked' });
    expect(res.status).toBe(401);
  });

  it('PUT oleh admin lalu GET mengembalikan nilai terbaru', async () => {
    const res = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ brand_name: 'HappyBouquet Test', whatsapp_number: '628111111111' });
    expect(res.status).toBe(200);
    expect(res.body.data.brand_name).toBe('HappyBouquet Test');
    expect(res.body.data.whatsapp_number).toBe('628111111111');

    const get = await request(app).get('/api/settings');
    expect(get.status).toBe(200);
    expect(get.body.data.brand_name).toBe('HappyBouquet Test');
    expect(get.body.data.whatsapp_number).toBe('628111111111');
  });

  it('PUT value non-string ditolak 422', async () => {
    const res = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ brand_name: 123 });
    expect(res.status).toBe(422);
  });

  it('key di luar allowlist di-strip dari respons', async () => {
    const res = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ unknown_field: 'hack', brand_name: 'Aman' });
    expect(res.status).toBe(200);
    expect(res.body.data.unknown_field).toBeUndefined();
    expect(res.body.data.brand_name).toBe('Aman');
  });
});

describe('Alias /api/analytics/collect (path storefront)', () => {
  it('route ter-mount: payload invalid -> 400, bukan 404', async () => {
    const res = await request(app).post('/api/analytics/collect').send({});
    expect(res.status).toBe(400);
  });
});
