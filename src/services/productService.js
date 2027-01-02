const db = require('../models');
const logger = require('../utils/logger');

const Product = db.Product;
const ProductCostTemplate = db.ProductCostTemplate;

const seo = require('./seoService');
const offerPrice = async product => {
  const record = await Product.findByPk(product.id,{
    attributes:[[sellingPrice,'amount']], include:[{model:db.Category,as:'category',attributes:[]}], raw:true,
  });
  return Number(record.amount);
};
const links = async product => {
  const setting = await db.StoreSetting.findOne({where:{key:'seo_canonical_url'}});
  const origin = setting?.value || process.env.STOREFRONT_URL || 'https://happybouquet.web.id';
  if (!require('../validators/seo').origin.safeParse(origin).success) throw new Error('Origin toko tidak valid.');
  const photo = product.photo_url;
  return {
    ctaUrl: new URL('/products/' + product.slug, origin).href,
    mediaUrl: photo && /^https:\/\//.test(photo) ? photo : photo && process.env.API_PUBLIC_URL
      ? new URL('/' + photo.replace(/^\/+/, ''), process.env.API_PUBLIC_URL).href : null,
  };
};

const { Op, literal, where: condition } = db.Sequelize;
// Filter dan urutan mengikuti pilihan pertama yang benar-benar dapat dibeli.
const sellingPrice = literal(`Product.price + COALESCE((
  SELECT size.delta FROM JSON_TABLE(Product.variants, '$.sizes[*]' COLUMNS (
    pos FOR ORDINALITY, remaining INT PATH '$.stock' DEFAULT '1' ON EMPTY, title VARCHAR(255) PATH '$.name', label VARCHAR(255) PATH '$.label',
    delta DECIMAL(15,2) PATH '$.priceModifier' DEFAULT '0' ON EMPTY
  )) AS size
  WHERE COALESCE(NULLIF(size.title,''),size.label,'') <> ''
    AND (JSON_UNQUOTE(JSON_EXTRACT(Product.variants,'$.kind')) IS NOT NULL OR LOWER(category.name) LIKE '%bunga%' OR LOWER(COALESCE(NULLIF(size.title,''),size.label)) NOT REGEXP 'tangkai|mawar')
    AND size.delta + Product.price > 0 ORDER BY
      IF(JSON_EXTRACT(Product.variants,'$.individual')=true AND Product.stock>0 AND size.remaining=0,1,0),
      size.pos LIMIT 1
),0)`);
async function attachRatings(rows) {
  if (!rows.length) return;
  const ratings = await db.ProductReview.findAll({
    attributes:['product_id',[db.sequelize.fn('AVG',db.sequelize.col('rating')),'average'],
      [db.sequelize.fn('COUNT',db.sequelize.col('id')),'count']],
    where:{product_id:rows.map(r=>r.id),state:'published'},group:['product_id'],raw:true,
  });
  const byId = new Map(ratings.map(row=>[row.product_id,row]));
  for (const row of rows) {
    row.setDataValue('rating', Number(byId.get(row.id)?.average || 0).toFixed(2));
    row.setDataValue('review_count', Number(byId.get(row.id)?.count || 0));
  }
}
const getAllProducts = async (filters = {}) => {
  const where = {};
  if (filters.activeOnly) where.is_active = true;
  if (filters.admin && filters.status && !filters.activeOnly) where.is_active=filters.status==='active';
  if (filters.type) where.type=filters.type;
  const hidden = ['gbp_location','gbp_post_name','gbp_posted','gbp_posted_at','revision','rating','review_count'];
  if (filters.categoryId) where.category_id = filters.categoryId;
  const include = [{ model:db.Category, as:'category' }];
  if (!filters.limit) {
    if (filters.includeCosts) include.push({ model: ProductCostTemplate, as: 'costTemplates' });
    include.push({ model: db.OrderChannel, as:'orderChannels' });
    const rows = await Product.findAll({where,include,attributes:filters.admin ? undefined : {exclude:hidden}});
    await attachRatings(rows);
    return rows;
  }
  if (filters.ids) where.id = filters.ids.split(',').map(Number);
  if (filters.stock==='empty') where.stock=0;
  else if (filters.stock) {
    where.stock = { [Op.gt]:0 };
    if (filters.stock !== 'available') where.type = filters.stock;
  }
  if (filters.q) {
    const like = { [Op.like]:'%' + filters.q + '%' };
    where[Op.or] = [{name:like},{sku:like},{description:like},{'$category.name$':like}];
  }
  where[Op.and] = [];
  if (filters.min != null) where[Op.and].push(condition(sellingPrice, Op.gte, filters.min));
  if (filters.max != null) where[Op.and].push(condition(sellingPrice, Op.lte, filters.max));
  const order = [['id',filters.sort==='newest'?'DESC':'ASC']];
  if (['name','name_desc'].includes(filters.sort)) order.unshift(['name',filters.sort==='name'?'ASC':'DESC']);
  if (['oldest','newest'].includes(filters.sort)) order.unshift(['createdAt',filters.sort==='oldest'?'ASC':'DESC']);
  if (['asc','desc'].includes(filters.sort)) order.unshift([sellingPrice,filters.sort.toUpperCase()]);
  const { count, rows } = await Product.findAndCountAll({
    where, include, order, subQuery:false, limit:filters.limit, offset:(filters.page-1)*filters.limit,
    attributes:['id','name','slug','price','variants','description','stock','photo_url','is_active','type',
      'preorder_duration','updatedAt','category_id','sku','image_alts','gallery_urls',
      ...(filters.admin ? [[sellingPrice,'initial_price']] : []),
      ...(filters.admin ? ['gbp_posted','createdAt'] : [])],
  });
  await Promise.all([seo.attach('product',rows),attachRatings(rows)]);
  return { rows, total:count, page:filters.page, limit:filters.limit };
};

const getProductById = async (id, includeCosts = false) => {
  const include = [
    { model: db.Category, as: 'category' },
    { model: db.OrderChannel, as: 'orderChannels' }
  ];
  
  if (includeCosts) {
    include.push({ model: ProductCostTemplate, as: 'costTemplates' });
  }

  const product = await Product.findByPk(id, { include });
  if (!product) throw new Error('Produk tidak ditemukan');
  return product;
};

const getProductBySlug = async (slug, includeCosts = false, admin = false) => {
  const include = [
    { model: db.Category, as: 'category' },
    { model: db.OrderChannel, as: 'orderChannels' }
  ];
  
  if (includeCosts) {
    include.push({ model: ProductCostTemplate, as: 'costTemplates' });
  }

  const attributes=admin ? undefined : {exclude:['gbp_posted','gbp_posted_at','gbp_location','gbp_post_name','revision']};
  const id = /^\d+$/.test(slug) ? Number(slug) : null;
  let product = await Product.findOne({ where: {slug}, include, attributes });
  if (!product && id) product = await Product.findByPk(id,{include,attributes});
  if (!product && !id) {
    const alias = await db.ProductAlias.findByPk(slug);
    if (alias) product = await Product.findByPk(alias.product_id, {include,attributes});
  }
  if (!product || (!admin && !product.is_active)) throw Object.assign(new Error('Produk tidak ditemukan'), {statusCode:404});
  const related = await Product.findAll({
    where: {category_id:product.category_id, is_active:true, stock:{[Op.gt]:0}, id:{[Op.ne]:product.id}},
    order:[['id','ASC']], limit:4, include:[{model:db.Category,as:'category'}],
    attributes:['id','name','slug','price','variants','photo_url','gallery_urls','image_alts','stock','type','preorder_duration'],
  });
  await attachRatings(related);
  product.setDataValue('related',related);
  await require('./reviewService').published(product);
  await seo.attach('product',[product]);
  return product;
};

const { writeProduct, syncChannels } = require('./productWriter');

async function saveProduct(id,data,actor) {
  const product = await writeProduct(id,data,actor);
  if (data.gbp_post && product.is_active && data.gbp_location) {
    try {
      const { GoogleBusinessService } = require('./googleBusiness.service');
      const price = new Intl.NumberFormat('id-ID').format(await offerPrice(product));
      const summary = [product.name + ' — Rp ' + price,product.description].filter(Boolean).join('\n');
      const result = await GoogleBusinessService.createPost(data.gbp_location,{
        summary,ctaType:'SHOP',...await links(product),
      });
      if (!result.name || result.error) throw new Error('Publikasi gagal');
      const prior = product.gbp_post_name;
      await product.update({gbp_posted:true,gbp_posted_at:new Date(),gbp_post_name:result.name,gbp_location:data.gbp_location});
      if (prior && prior!==result.name) await GoogleBusinessService.deletePost(prior).catch(()=>{
        product.setDataValue('warning','Kiriman baru terbit. Periksa kiriman lama di Google.');
      });
    } catch (error) {
      logger.error('Google Business gagal diperbarui',{productId:product.id});
      product.setDataValue('warning','Produk tersimpan. Periksa koneksi dan kiriman Google Business sebelum mencoba lagi.');
    }
  }
  return product;
}
const createProduct = (data,actor) => saveProduct(null,data,actor);
const updateProduct = (id,data,actor) => saveProduct(id,data,actor);

const deleteProduct = async (id) => {
  const product = await Product.findByPk(id);
  if (!product) throw new Error('Produk tidak ditemukan');
  await db.sequelize.transaction(async transaction => {
    await product.destroy({transaction});
    await db.SeoEntry.destroy({where:{scope:'product', target_key:String(id)},transaction});
  });
  logger.info('Produk dihapus', { productId: id });
};

const getCostTemplates = async (productId) => {
  await getProductById(productId);
  return await ProductCostTemplate.findAll({ where: { product_id: productId } });
};

const addCostTemplate = async (productId, data) => {
  await getProductById(productId);
  const template = await ProductCostTemplate.create({ product_id: productId, ...data });
  logger.info('Template biaya produk ditambahkan', { productId, templateId: template.id });
  return template;
};

const bulkAddCostTemplates = (productId,templates) => db.sequelize.transaction(async transaction=>{
  const product = await Product.findByPk(productId,{transaction,lock:transaction.LOCK.UPDATE});
  if (!product) throw new Error('Produk tidak ditemukan');
  const items = templates.map(({id,...t})=>({...t,product_id:productId}));
  await product.increment('revision',{transaction});
  return ProductCostTemplate.bulkCreate(items,{transaction});
});

const deleteCostTemplate = (templateId,product_id) => db.sequelize.transaction(async transaction=>{
  const product = await Product.findByPk(product_id,{transaction,lock:transaction.LOCK.UPDATE});
  if (!product) throw new Error('Produk tidak ditemukan');
  const count = await ProductCostTemplate.destroy({where:{id:templateId,product_id},transaction});
  if (!count) throw new Error('Template biaya tidak ditemukan');
  await product.increment('revision',{transaction});
});

const setProductChannels = async (id,channels) => db.sequelize.transaction(async transaction=>{
  const product = await Product.findByPk(id,{transaction,lock:transaction.LOCK.UPDATE});
  if (!product) throw new Error('Produk tidak ditemukan');
  await product.increment('revision',{transaction});
  return syncChannels(id,channels,transaction);
});

async function duplicateTitle(title, exclude) {
  const other = exclude ? {[Op.ne]:exclude} : {[Op.not]:null};
  const override = await db.SeoEntry.findOne({where:{scope:'product',target_key:other,title},attributes:['target_key']});
  if (override) return true;
  return !!await Product.findOne({where:{id:other,name:title},attributes:['id']});
}

module.exports = {
  duplicateTitle,
  getAllProducts,
  getProductById,
  getProductBySlug,
  createProduct,
  updateProduct,
  deleteProduct,
  getCostTemplates,
  addCostTemplate,
  bulkAddCostTemplates,
  deleteCostTemplate,
  setProductChannels,
};
