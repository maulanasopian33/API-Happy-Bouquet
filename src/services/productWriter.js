const db = require('../models');
const { saveProductSeo } = require('./seoService');
const { randomUUID } = require('crypto');
const { Op } = db.Sequelize;

const fail = (message,statusCode=422) => { throw Object.assign(new Error(message),{statusCode}); };
const conflict = () => fail('Produk berubah sejak dibuka. Muat ulang dan periksa perubahan sebelum menyimpan.',409);

function normalizeOptions(data,product) {
  const options = data.variants;
  if (!options) return;
  const skus = new Set();
  for (const key of ['sizes','wrappings','addons']) {
    const names = new Set(), ids = new Set();
    for (const item of options[key] || []) {
      const label = item.name || item.label;
      if (!label || names.has(label.trim().toLowerCase())) fail('Nama setiap pilihan dalam satu kelompok harus berbeda.');
      names.add(label.trim().toLowerCase());
      const prior = product?.variants?.[key]?.find(o => o.name === label);
      item.id = String(item.id || prior?.id || randomUUID());
      if (ids.has(item.id) || item.id.length > 100) fail('ID pilihan harus unik dan maksimal 100 karakter.');
      ids.add(item.id);
      if (key !== 'sizes') continue;
      if (Number(data.price ?? product?.price) + Number(item.priceModifier || 0) <= 0) fail('Harga setiap pilihan harus lebih dari nol.');
      if (options.individual) {
        if (!item.sku || skus.has(item.sku.toLowerCase()) || !Number.isInteger(item.stock)) {
          fail('Isi SKU yang berbeda dan stok untuk setiap ukuran.');
        }
        skus.add(item.sku.toLowerCase());
      }
    }
  }
  if (options.individual) {
    if (!options.sizes?.length) fail('Tambahkan ukuran untuk mengelola stok terpisah.');
    data.stock = options.sizes.reduce((n,o)=>n+o.stock,0);
    if (data.stock>2147483647) fail('Jumlah stok terlalu besar.');
  }
}

async function syncCosts(product_id, rows, transaction) {
  const existing = await db.ProductCostTemplate.findAll({where:{product_id},transaction,lock:transaction.LOCK.UPDATE});
  const remaining = new Map(existing.map(c=>[c.id,c]));
  for (const {id,...cost} of rows) {
    const saved = remaining.get(id);
    if (cost.material_id && saved?.material_id===cost.material_id && saved.quantity===cost.quantity) {
      cost.amount = saved.amount;
      cost.name = saved.name;
    } else if (cost.material_id) {
      const material = await db.Material.findByPk(cost.material_id,{transaction});
      if (!material) fail('Bahan yang dipilih tidak tersedia.');
      cost.name = material.name + ' x' + cost.quantity;
      cost.amount = Number(material.price_per_unit) * cost.quantity;
    }
    if (id) {
      if (!remaining.has(id)) conflict();
      await remaining.get(id).update(cost,{transaction});
      remaining.delete(id);
    } else await db.ProductCostTemplate.create({...cost,product_id},{transaction});
  }
  if (remaining.size) await db.ProductCostTemplate.destroy({where:{product_id,id:[...remaining.keys()]},transaction});
}

async function syncChannels(product_id, rows, transaction) {
  const ids = rows.map(r=>r.channel_id);
  if (ids.length && await db.OrderChannel.count({where:{id:ids},transaction}) !== ids.length) fail('Periksa saluran yang dipilih.');
  await db.ProductOrderChannel.destroy({where:{product_id},transaction});
  return db.ProductOrderChannel.bulkCreate(rows.map(row=>({...row,product_id})),{transaction});
}

async function writeProduct(id,input,actor) {
  const {gbp_post,gbp_location,revision,expected_stock,expected_sizes,costTemplates,channelEntries,seo,...data} = input;
  return db.sequelize.transaction(async transaction=>{
    const current = id ? await db.Product.findByPk(id,{transaction,lock:transaction.LOCK.UPDATE}) : null;
    if (id && !current) fail('Produk tidak ditemukan.',404);
    if (current && revision != null && revision!==current.revision) conflict();
    if (current && expected_stock != null && expected_stock!==current.stock) conflict();
    if (current && data.stock!=null && data.stock!==current.stock && expected_stock==null) conflict();
    if (current?.variants?.individual && expected_sizes &&
      current.variants.sizes.some(s=>expected_sizes[s.id]!==s.stock)) conflict();
    if (data.sku==='') data.sku=null;
    if (!current) {
      data.slug ||= data.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)+/g,'');
      if (!data.slug || /^\d+$/.test(data.slug)) data.slug='buket-'+(data.slug || randomUUID());
      data.stock ??= 0;
      data.rating=0;
      data.review_count=0;
    }
    if (data.slug && data.slug!==current?.slug) {
      if (await db.ProductAlias.findByPk(data.slug,{transaction})) fail('Alamat ini sudah digunakan sebagai alamat lama.',409);
      if (current) await db.ProductAlias.create({slug:current.slug,product_id:id},{transaction});
    }
    if (data.category_id && !await db.Category.findByPk(data.category_id,{transaction})) fail('Kategori tidak ditemukan.');
    if ((data.type ?? current?.type)==='preorder') {
      if (!(Object.hasOwn(data,'preorder_duration') ? data.preorder_duration : current?.preorder_duration)) fail('Isi waktu persiapan pre-order.');
    } else data.preorder_duration=null;
    for (const field of ['variants','specifications']) {
      if (data[field] && current?.[field] && typeof current[field]==='object') data[field]={...current[field],...data[field]};
    }
    if (current?.variants?.individual && data.variants===undefined) {
      if (data.stock != null && data.stock!==current.stock) fail('Atur stok pada masing-masing ukuran.');
    }
    if (current && data.variants && (current.variants?.individual || data.variants.individual) && expected_stock==null) conflict();
    if (data.variants?.kind===null) delete data.variants.kind;
    normalizeOptions(data,current);
    // Pengembalian stok harus tetap bisa menemukan ID ukuran pesanan yang sudah masuk.
    if (current && Object.hasOwn(data,'variants')) {
      const old = current.variants;
      const next = data.variants;
      if (Boolean(old?.individual)!==Boolean(next?.individual) ||
        (old?.individual && old.sizes.some(s=>!next?.sizes?.some(o=>o.id===s.id)))) {
        const reserved = await db.PublicOrder.findOne({where:{
          status:{[Op.notIn]:['cancelled','completed']},
          [Op.and]:db.Sequelize.where(db.sequelize.fn('JSON_CONTAINS',db.sequelize.col('items'),JSON.stringify({product_id:id})),1),
        },transaction});
        if (reserved) fail('Masih ada pesanan aktif. Pertahankan ukuran dan ubah stoknya menjadi nol dahulu.',409);
      }
    }
    if (data.price && !Object.hasOwn(data,'variants') && current?.variants?.sizes?.some(o=>data.price+Number(o.priceModifier || 0)<=0)) {
      fail('Harga setiap ukuran harus lebih dari nol.');
    }
    const product = current ? await current.update({...data,revision:current.revision+1},{transaction})
      : await db.Product.create(data,{transaction});
    if (costTemplates!==undefined) await syncCosts(product.id,costTemplates,transaction);
    if (channelEntries!==undefined) await syncChannels(product.id,channelEntries,transaction);
    if (seo!==undefined) await saveProductSeo(product,seo,actor,transaction);
    else if (current) await db.SeoEntry.update({canonical_path:''},{where:{
      scope:'product',target_key:String(id),canonical_path:{[Op.ne]:''},
    },transaction});
    return product;
  });
}
module.exports={writeProduct,syncChannels};
