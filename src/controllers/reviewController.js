const { z } = require('zod');
const reviews = require('../services/reviewService');
const { successResponse,errorResponse,validationErrorResponse } = require('../utils/response');
const id = z.coerce.number().int().positive();
const input = z.object({
  number:z.string().regex(/^HB-\d{6}-\d{4}$/), token:z.string().length(64), product_id:id,
  rating:z.number().int().min(1).max(5), comment:z.string().trim().min(3).max(600).regex(/^[^<>]*$/),
});
exports.handle = async (req,res) => {
  try {
    if (req.method === 'GET') return successResponse(res,'Antrean ulasan',await reviews.queue(id.parse(req.query.product_id),id.parse(req.query.page || '1'),req.query.pending==='true'));
    if (req.method === 'POST') {
      await reviews.submit(input.parse(req.body));
      return successResponse(res,'Ulasan diterima untuk ditinjau.',null,201);
    }
    await reviews.moderate(id.parse(req.params.id),z.enum(['published','rejected']).parse(req.body.state),req.user.id);
    return successResponse(res,'Moderasi tersimpan',null);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res,err,'Periksa isi ulasan',422);
    return errorResponse(res,err.statusCode ? err.message : 'Gagal memproses ulasan',null,err.statusCode || 500);
  }
};
