const seo = require('../services/seoService');
const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
exports.manage = async (req,res) => {
  try {
    const data = await seo.manage(req.params.scope, req.params.key, req.method, req.body, req.user.id);
    return successResponse(res, 'Pengaturan SEO', data);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Periksa teks dan URL SEO.', 422);
    return errorResponse(res, err.statusCode ? err.message : 'Gagal mengakses pengaturan SEO.', null, err.statusCode || 500);
  }
};
