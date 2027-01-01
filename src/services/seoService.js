const db = require('../models');
const { pages, privatePages, entry } = require('../validators/seo');
const fail = message => { throw Object.assign(new Error(message), { statusCode:422 }); };
const list = async (scope, keys) => {
  if (keys?.length === 0) return {};
  const where = { scope };
  if (keys) where.target_key = keys.map(String);
  const rows = await db.SeoEntry.findAll({ where, raw:true, attributes:{exclude:['id','createdAt','updated_by']} });
  return Object.fromEntries(rows.map(row => [row.target_key,row]));
};
const attach = async (scope, rows) => {
  const entries = await list(scope, rows.map(row => row.id));
  for (const row of rows) {
    const data = entries[row.id];
    if (scope==='product' && data) data.canonical_path='';
    row.setDataValue('seo', data || null);
  }
  return rows;
};
const saveProductSeo = async (product,input,actor,transaction) => {
  const where = {scope:'product',target_key:String(product.id)};
  if (input == null) return db.SeoEntry.destroy({where,transaction});
  const data = entry.parse(input);
  if (data.canonical_path && data.canonical_path !== '/products/' + product.slug) {
    fail('Alamat utama harus sama dengan alamat produk ini. Kosongkan agar otomatis.');
  }
  // URL sendiri mengikuti perubahan slug, termasuk pada entri lama.
  await db.SeoEntry.upsert({...where,...data,canonical_path:'',updated_by:actor},{transaction});
};
const manage = async (scope, key, method, input, actor) => db.sequelize.transaction(async transaction => {
  const where = { scope, target_key:key };
  const model = scope === 'product' ? db.Product : scope === 'category' ? db.Category : null;
  const target = model && /^[1-9]\d{0,9}$/.test(key) && await model.findByPk(key,{transaction,lock:transaction.LOCK.UPDATE});
  if (scope === 'page' ? !pages.includes(key) : !target) fail('Target SEO tidak ditemukan.');
  if (scope === 'product' && method !== 'GET') {
    await saveProductSeo(target,method==='DELETE' ? null : input,actor,transaction);
    await target.update({revision:target.revision+1},{transaction});
    return db.SeoEntry.findOne({where,transaction});
  }
  if (method === 'DELETE') {
    await db.SeoEntry.destroy({ where, transaction });
    return null;
  }
  if (method === 'PUT') {
    const data = entry.parse(input);
    if (scope === 'page' && privatePages.includes(key) && (data.index_policy === 'index' || data.canonical_path)) {
      fail('Halaman privat tidak dapat diindeks atau dialihkan.');
    }
    const path = data.canonical_path;
    if (path && path !== '/' && !pages.filter(p => p !== 'home' && !privatePages.includes(p)).includes(path.slice(1))) {
      const [, kind, slug] = path.split('/');
      const category = kind === 'category' && slug ? await db.Category.findByPk(Number(slug.split('-')[0]) || 0) : null;
      const categoryPath = category && '/category/' + category.id + '-' + (category.name.toLowerCase()
        .replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'') || 'koleksi');
      const valid = path === categoryPath;
      if (!valid) fail('Gunakan jalur halaman toko yang aktif.');
    }
    await db.SeoEntry.upsert({ ...where, ...data, updated_by:actor }, { transaction });
  }
  return db.SeoEntry.findOne({ where, transaction });
});
module.exports = { list, attach, manage, saveProductSeo };
