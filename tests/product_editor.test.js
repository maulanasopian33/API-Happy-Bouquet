const request = require('supertest');
const app = require('../src/app');
const db = require('../src/models');
let auth,channel;
const call = (method,path='',body) => request(app)[method]('/api/products'+path).set('Authorization',auth).send(body);
const read = async slug => (await call('get','/slug/'+slug+'?include_costs=true')).body.data;
beforeAll(async()=>{
  await db.sequelize.sync({force:true});
  await db.User.create({name:'Admin',email:'editor@example.org',role:'admin',password:await require('bcryptjs').hash('contohuji',5)});
  auth='Bearer '+(await request(app).post('/api/auth/login').send({email:'editor@example.org',password:'contohuji'})).body.data.token;
  channel=await db.OrderChannel.create({name:'Toko'});
});
afterAll(()=>db.sequelize.close());

it('menyimpan semua bagian, menjaga data saat edit sebagian dan mendeteksi stok berubah',async()=>{
  const res=await call('post','',{
    name:'Mawar',price:100000,stock:20,variants:{addons:[{name:'Vas',price:30000}]},
    specifications:{careInstructions:[{step:1,title:'Air',description:'Ganti'}]},
    costTemplates:[{name:'Listrik',amount:5000,cost_type:'overhead'}],
    seo:{title:'Buket mawar'},channelEntries:[{channel_id:channel.id}],
  });
  expect(res.status).toBe(201);
  const product=await read('mawar'), path='/'+product.id;
  expect(product.seo.title).toBe('Buket mawar');
  expect((await call('get','/seo-check?title=Buket%20mawar')).body.data.duplicate).toBe(true);
  expect((await call('get','/seo-check?title=Buket%20mawar&exclude='+product.id)).body.data.duplicate).toBe(false);
  expect((await request(app).get('/api/products/seo-check?title=Mawar')).status).toBe(401);
  await db.Product.update({stock:17},{where:{id:product.id}});
  expect((await call('put',path,{stock:22,expected_stock:20})).status).toBe(409);
  expect((await call('put',path,{revision:product.revision,name:'Buket mawar',variants:{sizes:[]},channelEntries:[]})).status).toBe(200);
  expect((await call('put',path,{revision:product.revision,description:'lama'})).status).toBe(409);
  const next=await read('mawar');
  expect(next.stock).toBe(17);
  expect(next.costTemplates[0].cost_type).toBe('overhead');
  expect(next.variants.addons).toEqual(product.variants.addons);
  expect(next.specifications).toEqual(product.specifications);
  expect(next.orderChannels).toHaveLength(0);
  expect((await call('put',path,{price:200000,costTemplates:[],seo:{canonical_path:'/products/lain'}})).status).toBe(422);
  const same=await read('mawar');
  expect(Number(same.price)).toBe(100000);
  expect(same.costTemplates).toHaveLength(1);
  expect((await request(app).put('/api/admin/seo/product/'+product.id).set('Authorization',auth)
    .send({canonical_path:'/'})).status).toBe(422);
  const pub=(await request(app).get('/api/products/slug/mawar')).body.data;
  expect(pub.gbp_location).toBeUndefined();
  expect(pub.costTemplates).toBeUndefined();
});
it('menolak harga nol, stok negatif dan durasi kosong serta menerima multipart',async()=>{
  for(const bad of [{stock:-1},{price:0},{type:'preorder'},{variants:{sizes:[{name:'M',priceModifier:-100}]}}]){
    expect((await call('post','',{name:'Tes baru',price:100,...bad})).status).toBe(422);
  }
  const res=await request(app).post('/api/products').set('Authorization',auth).field('name','Melati').field('price','45000').field('is_active','false');
  expect(res.status).toBe(201);
  expect((await call('get','?limit=10&status=inactive&stock=empty')).body.data.total).toBe(1);
  expect((await request(app).get('/api/products?limit=10&status=inactive')).body.data.rows.every(r=>r.is_active)).toBe(true);
});
