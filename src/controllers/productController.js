const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const productService = require('../services/productService');
const { z } = require('zod');

const {createProductSchema,updateProductSchema,costTemplateSchema,channels:productChannelSchema} = require('../validators/productValidator');

const bulkCostTemplateSchema = z.array(costTemplateSchema).min(1, 'Minimal 1 template biaya');

const canViewCosts = (req) => {
  if (req.user && ['admin', 'super_admin'].includes(String(req.user.role).toLowerCase())) {
    return true;
  }
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || req.cookies?.hb_token;
  if (!token || token === 'null') return false;
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) return false;
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, secret);
    return ['admin', 'super_admin'].includes(String(decoded.role).toLowerCase());
  } catch {
    return false;
  }
};

const getAllProducts = async (req, res) => {
  try {
    const activeOnly = req.query.active === 'true' || !canViewCosts(req);
    const filters = req.query.page || req.query.limit ? z.object({
      limit:z.coerce.number().int().min(1).max(100).default(12), page:z.coerce.number().int().min(1).max(100000).default(1),
      q:z.string().trim().max(120).optional(), ids:z.string().regex(/^\d+(,\d+){0,99}$/).optional(),
      stock:z.enum(['available','ready','preorder','empty']).optional(),
      type:z.enum(['ready','preorder']).optional(), status:z.enum(['active','inactive']).optional(),
      sort:z.enum(['name','name_desc','newest','oldest','asc','desc']).optional(),
      min:z.coerce.number().nonnegative().optional(),max:z.coerce.number().nonnegative().optional(),
    }).parse(req.query) : {};
    const categoryId = req.query.category_id ? Number(req.query.category_id) : undefined;
    const includeCosts = canViewCosts(req) && req.query.include_costs === 'true';
    
    const products = await productService.getAllProducts({ activeOnly, categoryId, includeCosts, admin:canViewCosts(req), ...filters });
    return successResponse(res, 'Daftar produk berhasil diambil', products);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res,err,'Periksa filter produk',422);
    return errorResponse(res, 'Katalog belum tersedia', null, 503);
  }
};

const getProductBySlug = async (req, res) => {
  try {
    const includeCosts = canViewCosts(req) && req.query.include_costs === 'true';
    const product = await productService.getProductBySlug(req.params.slug, includeCosts, canViewCosts(req));
    return successResponse(res, 'Produk berhasil diambil', product);
  } catch (err) {
    return errorResponse(res, err.statusCode ? err.message : 'Produk belum dapat dimuat', null, err.statusCode || 503);
  }
};

const save = (create) => async (req,res) => {
  try {
    const body = {...req.body};
    if (req.file) body.photo_url = '/public/uploads/products/' + req.file.filename;
    const data = (create ? createProductSchema : updateProductSchema).parse(body);
    const product = create ? await productService.createProduct(data,req.user.id)
      : await productService.updateProduct(z.coerce.number().int().positive().parse(req.params.id),data,req.user.id);
    return successResponse(res, 'Produk tersimpan', product, create ? 201 : 200);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res,err,'Periksa isian produk.',422);
    if (err.name === 'SequelizeUniqueConstraintError') return errorResponse(res,'Alamat produk atau SKU sudah digunakan.',null,409);
    if (err.statusCode) return errorResponse(res,err.message,null,err.statusCode);
    require('../utils/logger').error('Simpan produk gagal',{message:err.message});
    return errorResponse(res,'Produk belum tersimpan. Silakan coba lagi.',null,500);
  }
};
const createProduct = save(true);
const updateProduct = save(false);

const deleteProduct = async (req, res) => {
  try {
    await productService.deleteProduct(Number(req.params.id));
    return successResponse(res, 'Produk berhasil dihapus');
  } catch (err) {
    return errorResponse(res, err.message, null, 404);
  }
};

const getCostTemplates = async (req, res) => {
  try {
    const templates = await productService.getCostTemplates(Number(req.params.id));
    return successResponse(res, 'Template biaya berhasil diambil', templates);
  } catch (err) {
    return errorResponse(res, err.message, null, 404);
  }
};

const bulkAddCostTemplates = async (req, res) => {
  try {
    const templates = bulkCostTemplateSchema.parse(req.body);
    const created = await productService.bulkAddCostTemplates(Number(req.params.id), templates);
    return successResponse(res, `${created.length} template biaya berhasil ditambahkan`, created, 201);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message, null, 404);
  }
};

const deleteCostTemplate = async (req, res) => {
  try {
    await productService.deleteCostTemplate(Number(req.params.templateId),Number(req.params.id));
    return successResponse(res, 'Template biaya berhasil dihapus');
  } catch (err) {
    return errorResponse(res, err.message, null, 404);
  }
};

const setProductChannels = async (req, res) => {
  try {
    const channels = productChannelSchema.parse(req.body);
    const result = await productService.setProductChannels(Number(req.params.id), channels);
    return successResponse(res, 'Order channels produk berhasil diperbarui', result);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message, null, 404);
  }
};

async function checkSeo(req,res) {
  const input = z.object({title:z.string().trim().min(1).max(255),exclude:z.string().regex(/^\d+$/).optional()}).safeParse(req.query);
  if (!input.success) return validationErrorResponse(res,input.error,'Periksa judul.',422);
  try {
    const duplicate = await productService.duplicateTitle(input.data.title,input.data.exclude);
    return successResponse(res,'Judul diperiksa',{duplicate});
  } catch {return errorResponse(res,'Judul belum bisa diperiksa',null,503);}
}

module.exports = {
  checkSeo,
  getAllProducts,
  getProductBySlug,
  createProduct,
  updateProduct,
  deleteProduct,
  getCostTemplates,
  bulkAddCostTemplates,
  deleteCostTemplate,
  setProductChannels,
};
