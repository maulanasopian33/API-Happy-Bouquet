const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const settingService = require('../services/settingService');
const { z } = require('zod');

const { json, shipping, payments, delivery, validDate } = require('../validators/commerce');
const seo = require('../validators/seo');
// Zod strip-mode: key di luar skema dibuang otomatis (allowlist ganda di service)
const settingsSchema = z.object({
  brand_name: z.string().max(500).optional(),
  whatsapp_number: z.string().max(500).optional(),
  email: z.string().max(500).optional(),
  address: z.string().max(500).optional(),
  hours: z.string().max(500).optional(),
  instagram_url: z.string().max(500).optional(),
  tiktok_url: z.string().max(500).optional(),
  shopee_url: z.string().max(500).optional(),
  tiktok_shop_url: z.string().max(500).optional(),
  // SEO & Webmaster Settings (CR-0006)
  seo_meta_title: z.string().max(500).optional(),
  seo_meta_description: z.string().max(1000).optional(),
  seo_meta_keywords: z.string().max(1000).optional(),
  seo_canonical_url: seo.origin.optional(),
  seo_title_pattern: z.string().max(255).optional(),
  seo_profile: json(seo.profile),
  seo_merchant: json(z.object({
    shipping: z.object({cost:z.number().nonnegative(),region:z.string().trim().min(1).max(100),days:z.number().int().positive()}).optional(),
    returns: z.object({days:z.number().int().positive()}).optional(),
  })),
  seo_training: z.enum(['allow','disallow']).optional(),
  seo_og_image: seo.image.optional(),
  seo_google_verification: z.string().max(255).optional(),
  seo_bing_verification: z.string().max(255).optional(),
  seo_robots_directive: z.enum(['index, follow','noindex, follow','noindex, nofollow','']).optional(),
  seo_llms_summary: z.string().max(5000).optional(),
  // Dynamic Content & CMS Settings (CR-0007)
  shipping_options: json(shipping),
  delivery_rules: json(delivery),
  payment_methods_config: json(payments),
  store_bank_accounts: z.string().max(20000).optional(),
  home_trust_stats: z.string().max(20000).optional(),
  home_trust_badges: z.string().max(20000).optional(),
  home_testimonials: z.string().max(50000).optional(),
  store_faqs: z.string().max(50000).optional(),
  about_brand_story: z.string().max(50000).optional(),
  about_values: z.string().max(50000).optional(),
  page_returns_content:z.string().max(15000).optional(),
  policy_dates: json(z.object({
    returns:z.string().refine(validDate).optional(),
    shipping:z.string().refine(validDate).optional(),
    terms:z.string().refine(validDate).optional(),
    privacy:z.string().refine(validDate).optional(),
  })),
  page_shipping_content: z.string().max(100000).optional(),
  page_terms_content: z.string().max(100000).optional(),
  page_privacy_content: z.string().max(100000).optional(),
});

const getSettings = async (_req, res) => {
  try {
    const settings = await settingService.getAllSettings(Boolean(_req.user));
    return successResponse(res, 'Pengaturan toko berhasil diambil', settings);
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

const updateSettings = async (req, res) => {
  try {
    const data = settingsSchema.parse(req.body);
    const settings = await settingService.upsertSettings(data);
    return successResponse(res, 'Pengaturan toko berhasil diperbarui', settings);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message);
  }
};

module.exports = {
  getSettings,
  updateSettings,
};
