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
    pos FOR ORDINALITY, title VARCHAR(255) PATH '$.name', label VARCHAR(255) PATH '$.label',
    delta DECIMAL(15,2) PATH '$.priceModifier' DEFAULT '0' ON EMPTY
  )) AS size
  WHERE COALESCE(NULLIF(size.title,''),size.label,'') <> ''
    AND (LOWER(category.name) LIKE '%bunga%' OR LOWER(COALESCE(NULLIF(size.title,''),size.label)) NOT REGEXP 'tangkai|mawar')
    AND size.delta + Product.price >= 0 ORDER BY size.pos LIMIT 1
),0)`);
const getAllProducts = async (filters = {}) => {
  const where = {};
  if (filters.activeOnly) where.is_active = true;
  if (filters.categoryId) where.category_id = filters.categoryId;
  const include = [{ model:db.Category, as:'category' }];
  if (!filters.limit) {
    if (filters.includeCosts) include.push({ model: ProductCostTemplate, as: 'costTemplates' });
    include.push({ model: db.OrderChannel, as:'orderChannels' });
    return Product.findAll({where,include});
  }
  if (filters.ids) where.id = filters.ids.split(',').map(Number);
  if (filters.stock) {
    where.stock = { [Op.gt]:0 };
    if (filters.stock !== 'available') where.type = filters.stock;
  }
  if (filters.q) {
    const like = { [Op.like]:'%' + filters.q + '%' };
    where[Op.or] = [{name:like},{description:like},{'$category.name$':like}];
  }
  where[Op.and] = [];
  if (filters.min != null) where[Op.and].push(condition(sellingPrice, Op.gte, filters.min));
  if (filters.max != null) where[Op.and].push(condition(sellingPrice, Op.lte, filters.max));
  const order = [['id','ASC']];
  if (filters.sort === 'name') order.unshift(['name','ASC']);
  if (['asc','desc'].includes(filters.sort)) order.unshift([sellingPrice,filters.sort.toUpperCase()]);
  const { count, rows } = await Product.findAndCountAll({
    where, include, order, subQuery:false, limit:filters.limit, offset:(filters.page-1)*filters.limit,
    attributes:['id','name','slug','price','variants','description','stock','photo_url','is_active','type',
      'preorder_duration','updatedAt','category_id'],
  });
  await seo.attach('product', rows);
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

  const id = /^\d+$/.test(slug) ? Number(slug) : null;
  let product = await Product.findOne({ where: {slug}, include });
  if (!product && id) product = await Product.findByPk(id,{include});
  if (!product && !id) {
    const alias = await db.ProductAlias.findByPk(slug);
    if (alias) product = await Product.findByPk(alias.product_id, {include});
  }
  if (!product || (!admin && !product.is_active)) throw Object.assign(new Error('Produk tidak ditemukan'), {statusCode:404});
  const related = await Product.findAll({
    where: {category_id:product.category_id, is_active:true, stock:{[Op.gt]:0}, id:{[Op.ne]:product.id}},
    order:[['id','ASC']], limit:4, include:[{model:db.Category,as:'category'}],
    attributes:['id','name','slug','price','variants','photo_url','stock','type','preorder_duration'],
  });
  product.setDataValue('related',related);
  await require('./reviewService').published(product);
  await seo.attach('product',[product]);
  return product;
};

const normalizeOptions = (data, previous = {}) => {
  if (!data.variants) return;
  for (const key of ['sizes', 'wrappings', 'addons']) {
    if (!Array.isArray(data.variants[key])) continue;
    const used = new Set();
    for (const item of data.variants[key]) {
      const prior = previous?.[key]?.find(o => o.name === item.name);
      item.id = String(item.id || prior?.id || require('crypto').randomUUID());
      if (used.has(item.id) || item.id.length > 100) throw new Error('ID pilihan produk harus unik dan maksimal 100 karakter');
      used.add(item.id);
    }
  }
};

const createProduct = async (data) => {
  const { gbp_post, gbp_location, ...productData } = data;
  if (!productData.slug) {
    productData.slug = productData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  }
  normalizeOptions(productData);
  if (!productData.slug || /^\d+$/.test(productData.slug)) productData.slug = 'buket-' + (productData.slug || require('crypto').randomUUID());
  if (await db.ProductAlias.findByPk(productData.slug)) throw new Error('Slug merupakan alamat lama produk lain.');
  const product = await Product.create(productData);
  logger.info('Produk berhasil dibuat', { productId: product.id, name: product.name });

  if (gbp_post && gbp_location) {
    try {
      const { GoogleBusinessService } = require('./googleBusiness.service');
      let summary = product.name;
      if (product.price) summary += ` — Rp ${new Intl.NumberFormat('id-ID').format(await offerPrice(product))}`;
      if (product.description) summary += `\n${product.description}`;
      const { ctaUrl, mediaUrl } = await links(product);
      const result = await GoogleBusinessService.createPost(gbp_location, {
        summary,
        ctaType: 'SHOP',
        ctaUrl,
        mediaUrl,
      });
      if (!result.error) {
        await product.update({
          gbp_posted: true,
          gbp_posted_at: new Date(),
          gbp_post_name: result.name || null,
          gbp_location,
        });
        logger.info('Produk dipromosikan ke GBP', { productId: product.id, location: gbp_location });
      }
    } catch (e) {
      logger.error('Gagal post produk ke GBP', { error: e.message });
    }
  }

  return product;
};

const updateProduct = async (id, data) => {
  const product = await Product.findByPk(id);
  if (!product) throw new Error('Produk tidak ditemukan');

  const { gbp_post, gbp_location, ...productData } = data;
  normalizeOptions(productData, product.variants);
  const updated = await db.sequelize.transaction(async transaction => {
    await product.reload({transaction,lock:transaction.LOCK.UPDATE});
    if (productData.slug && productData.slug !== product.slug) {
      if (!/^(?![0-9]+$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productData.slug) || await db.ProductAlias.findByPk(productData.slug,{transaction})) {
        throw new Error('Slug tidak sah atau sudah menjadi alamat lama.');
      }
      await db.ProductAlias.create({slug:product.slug,product_id:product.id},{transaction});
    } else delete productData.slug;
    return product.update(productData,{transaction});
  });
  logger.info('Produk diperbarui', { productId: id });

  if (gbp_post && gbp_location) {
    try {
      const { GoogleBusinessService } = require('./googleBusiness.service');
      let summary = updated.name;
      if (updated.price) summary += ` — Rp ${new Intl.NumberFormat('id-ID').format(await offerPrice(updated))}`;
      if (updated.description) summary += `\n${updated.description}`;
      const { ctaUrl, mediaUrl } = await links(updated);

      if (updated.gbp_post_name) {
        await GoogleBusinessService.deletePost(updated.gbp_post_name).catch(() => {});
      }
      const result = await GoogleBusinessService.createPost(gbp_location, {
        summary,
        ctaType: 'SHOP',
        ctaUrl,
        mediaUrl,
      });
      if (!result.error) {
        await updated.update({
          gbp_posted: true,
          gbp_posted_at: new Date(),
          gbp_post_name: result.name || null,
          gbp_location,
        });
        logger.info('Produk dipromosikan ulang ke GBP', { productId: id, location: gbp_location });
      }
    } catch (e) {
      logger.error('Gagal post produk ke GBP', { error: e.message });
    }
  }

  return updated;
};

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

const bulkAddCostTemplates = async (
  productId,
  templates
) => {
  await getProductById(productId);
  const items = templates.map((t) => ({ product_id: productId, ...t }));
  const created = await ProductCostTemplate.bulkCreate(items);
  logger.info(`${created.length} template biaya produk dibuat untuk produk ${productId}`);
  return created;
};

const deleteCostTemplate = async (templateId) => {
  const template = await ProductCostTemplate.findByPk(templateId);
  if (!template) throw new Error('Template biaya tidak ditemukan');
  await template.destroy();
  logger.info('Template biaya dihapus', { templateId });
};

const setProductChannels = async (productId, channels) => {
  await getProductById(productId);
  
  const channelIds = channels.map((c) => c.channel_id);
  const existingChannels = await db.OrderChannel.findAll({
    where: { id: channelIds }
  });

  if (existingChannels.length !== [...new Set(channelIds)].length) {
    throw new Error('Satu atau lebih Order Channel ID tidak ditemukan di database. Pastikan anda sudah membuat channel tersebut di menu Sistem Order.');
  }

  return await db.sequelize.transaction(async (t) => {
    await db.ProductOrderChannel.destroy({ where: { product_id: productId }, transaction: t });
    const items = channels.map((c) => ({ product_id: productId, ...c }));
    const created = await db.ProductOrderChannel.bulkCreate(items, { transaction: t });
    logger.info(`Set ${created.length} order channels for product ${productId}`);
    return created;
  });
};

module.exports = {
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
