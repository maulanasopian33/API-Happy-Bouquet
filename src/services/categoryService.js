const db = require('../models');
const logger = require('../utils/logger');

const Category = db.Category;

const getAllCategories = async () => {
  const rows = await Category.findAll({attributes:{include:[
    [db.Sequelize.literal('(SELECT count(*) FROM Products p WHERE p.category_id = Category.id AND p.is_active = 1)'), 'product_count'],
    [db.Sequelize.literal('(SELECT count(*) FROM Products p WHERE p.category_id = Category.id AND p.is_active = 1 AND p.stock > 0)'), 'available_count'],
  ]}});
  return require('./seoService').attach('category', rows);
};

const getCategoryById = async (id) => {
  const category = await Category.findByPk(id);
  if (!category) throw new Error('Kategori tidak ditemukan');
  await require('./seoService').attach('category', [category]);
  return category;
};

const createCategory = async (data) => {
  const category = await Category.create(data);
  logger.info('Kategori berhasil dibuat', { categoryId: category.id, name: category.name });
  return category;
};

const updateCategory = async (id, data) => {
  const category = await Category.findByPk(id);
  if (!category) throw new Error('Kategori tidak ditemukan');
  const updated = await category.update(data);
  logger.info('Kategori diperbarui', { categoryId: id });
  return updated;
};

const deleteCategory = async (id) => {
  const category = await Category.findByPk(id);
  if (!category) throw new Error('Kategori tidak ditemukan');
  await db.sequelize.transaction(async transaction => {
    await category.destroy({transaction});
    await db.SeoEntry.destroy({where:{scope:'category', target_key:String(id)},transaction});
  });
  logger.info('Kategori dihapus', { categoryId: id });
};

module.exports = {
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
