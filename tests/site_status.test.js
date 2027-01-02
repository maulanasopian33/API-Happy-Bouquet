const request = require('supertest');
const app = require('../src/app');
const db = require('../src/models');
const jwt = require('jsonwebtoken');
const path = '/api/site-status';
let admin, auth;
const config = { mode: 'prelaunch', title: 'Segera hadir', message: 'Sampai bertemu!', revision: 0 };
const put = body => request(app).put(path).set('Authorization', auth).send(body);
const grant = revision => request(app).post(path + '/grant').set('Authorization', auth).send({ revision });
const use = (code, launch) => request(app).post(path + '/ceremony').send({ code, launch });
beforeAll(async () => {
  await db.sequelize.sync({ force: true });
  admin = await db.User.create({ name: 'Admin', email: 'site@example.test', password: 'test', role: 'admin' });
  auth = 'Bearer ' + jwt.sign({ id: admin.id, role: 'admin' }, process.env.JWT_SECRET);
});
beforeEach(async () => {
  await db.StoreSetting.destroy({ where: { key: 'site_status' } });
});
afterAll(async () => {
  await db.StoreSetting.destroy({ where: { key: 'site_status' } });
  await db.sequelize.close();
});

it('menolak perubahan tanpa admin, menolak versi lama dan menghentikan checkout saat pemeliharaan', async () => {
  expect((await request(app).get(path)).body.data.mode).toBe('open');
  await request(app).put(path).send(config).expect(401);
  await request(app).post(path + '/grant').send({revision: 0}).expect(401);
  await put({ ...config, message: ' ' }).expect(422);
  await put({ ...config, mode: 'maintenance' }).expect(200);
  await put(config).expect(409);
  await grant(1).expect(409);
  for (const route of ['quote','public']) await request(app).post('/api/orders/' + route).send({}).expect(503);
  await put({ mode: 'open', revision: 1 }).expect(200);
});

it('menjaga izin tetap privat dan membuka toko tepat sekali', async () => {
  await put(config).expect(200);
  const old = (await grant(1)).body.data.code;
  const { code } = (await grant(1)).body.data;
  await use(old, true).expect(403);
  await use(code, false).expect(200);
  const state = (await request(app).get(path)).body.data;
  expect(state.mode).toBe('prelaunch');
  expect(state.ticket).toBeUndefined();
  expect((await request(app).get('/api/settings')).body.data.site_status).toBeUndefined();
  const results = await Promise.all([use(code, true), use(code, true)]);
  expect(results.map(r => r.status).sort()).toEqual([200,403]);
  expect((await request(app).get(path)).body.data.mode).toBe('open');
  await use(code, false).expect(403);
});

it('membatalkan izin ketika pengumuman berubah atau hak admin dicabut', async () => {
  await put(config);
  const { code } = (await grant(1)).body.data;
  await put({ ...config, revision: 1, message: 'Besok' });
  await use(code, true).expect(403);
  const fresh = (await grant(2)).body.data.code;
  await admin.destroy();
  await use(fresh, true).expect(403);
});
