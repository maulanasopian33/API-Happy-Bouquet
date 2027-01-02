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

it('melindungi data admin di alamat lama dan mempertahankan biaya bahan yang tidak diubah',async()=>{
  const material=await db.Material.create({name:'Pita',price_per_unit:500,unit:'m',category:'Bahan'});
  const created=await call('post','',{name:'Kado Lama',price:50000,sku:'HB-LEGACY',is_active:true,
    costTemplates:[{name:'Pita',amount:1000,cost_type:'material',quantity:2,material_id:material.id}]});
  expect(created.status).toBe(201);
  const old=await read('kado-lama');
  await material.update({price_per_unit:750});
  expect((await call('put','/'+old.id,{slug:'kado-baru',costTemplates:[
    old.costTemplates[0],{name:'Jasa',amount:5000,cost_type:'labor'}
  ]})).status).toBe(200);
  const item=(await request(app).get('/api/products/slug/kado-lama?include_costs=true')).body.data;
  expect(item.slug).toBe('kado-baru');
  for(const key of ['revision','gbp_location','gbp_post_name','costTemplates']) expect(item).not.toHaveProperty(key);
  expect(Number((await read('kado-baru')).costTemplates.find(c=>c.material_id).amount)).toBe(1000);
  expect((await call('get','?limit=12&q=HB-LEGACY')).body.data.total).toBe(1);
});

it('menerbitkan kebijakan yang lengkap saja',async()=>{
  const update=value=>request(app).put('/api/settings').set('Authorization',auth).send({seo_merchant:JSON.stringify(value)});
  const policy={shipping:{region:'Bogor',cost:15000,days:2},returns:{days:1}};
  expect((await update(policy)).status).toBe(200);
  expect((await update({returns:{days:-1}})).status).toBe(422);
  expect(JSON.parse((await request(app).get('/api/settings')).body.data.seo_merchant)).toEqual(policy);
});

it('menolak stok ukuran yang kedaluwarsa walaupun stok total sama',async()=>{
  const created=await call('post','',{name:'Paket Kado',price:50000,variants:{kind:'package',individual:true,
    sizes:[{id:'s',name:'Kecil',sku:'KA-S',stock:1},{id:'l',name:'Besar',sku:'KA-L',stock:2}]}});
  expect(created.status).toBe(201);
  const path='/'+created.body.data.id;
  expect((await call('put',path,{variants:{kind:null},expected_sizes:{s:2,l:1},expected_stock:3})).status).toBe(409);
  const res=await call('put',path,{variants:{kind:null},expected_sizes:{s:1,l:2},expected_stock:3});
  expect(res.status).toBe(200);
  expect(res.body.data.variants.kind).toBeUndefined();
});

it('menampilkan hanya kanal aktif beserta tautan produk pada detail publik', async () => {
  const active = await db.OrderChannel.create({ name:'WhatsApp', is_active:true });
  const disabled = await db.OrderChannel.create({ name:'Tutup', is_active:false });
  await call('post','',{name:'Pita emas',price:100000,stock:4,is_active:true,channelEntries:[
    {channel_id:active.id,store_url:'https://wa.me/628111111111'},
    {channel_id:disabled.id,store_url:'https://example.org/tutup'},
  ]}).expect(201);
  const res = await request(app).get('/api/products/slug/pita-emas').expect(200);
  expect(res.body.data.orderChannels).toMatchObject([{ name:'WhatsApp', ProductOrderChannel:{store_url:'https://wa.me/628111111111'} }]);
  expect((await read('pita-emas')).orderChannels).toHaveLength(2);
});
