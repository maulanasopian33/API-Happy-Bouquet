const { z } = require('zod');
const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const site = require('../services/siteStatusService');

const version = z.object({ revision: z.number().int().nonnegative() });
const config = version.extend({
  mode: z.enum(['open', 'maintenance', 'prelaunch']),
  title: z.string().trim().max(100).default(''),
  message: z.string().trim().max(1200).default(''),
  expectedAt: z.string().datetime().nullable().default(null),
}).strict().refine(v => v.mode === 'open' || (v.title && v.message), 'Isi judul dan pengumuman.');
const permission = z.object({ code: z.string().regex(/^[a-f0-9]{64}$/), launch: z.boolean() }).strict();

const respond = action => async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    return successResponse(res, 'Status situs', await action(req));
  } catch (err) {
    if (err instanceof z.ZodError) return validationErrorResponse(res, err, 'Periksa pengaturan situs.', 422);
    if ([403, 409].includes(err.statusCode)) return errorResponse(res, err.message, null, err.statusCode);
    return next(err);
  }
};

const requireOpen = async (_req, res, next) => {
  try {
    const state = await site.status();
    if (state.mode === 'open') return next();
    return errorResponse(res, state.title, { code: 'STORE_CLOSED' }, 503);
  } catch (err) { return next(err); }
};

module.exports = {
  get: respond(() => site.status()),
  save: respond(req => site.save(config.parse(req.body), req.user.id)),
  grant: respond(req => site.grant(version.strict().parse(req.body).revision, req.user.id)),
  ceremony: respond(req => site.ceremony(permission.parse(req.body))),
  requireOpen,
};
