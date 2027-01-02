const { z } = require('zod');
const { json, shipping, payments, delivery, validDate } = require('./commerce');
const seo = require('./seo');

// Zod strip-mode removes keys outside the schema; the service applies its own allowlist too.
const faqItemsSchema = z.array(z.object({
  q: z.string().trim().min(1).max(300),
  a: z.string().trim().min(1).max(4000),
})).max(50);
const policySectionsSchema = z.array(z.object({
  title: z.string().max(200).optional(),
  content: z.string().trim().min(1).max(10000),
})).max(30);
const fitsTextColumn = value => Buffer.byteLength(value, 'utf8') <= 65535;
const faqContent = z.string().max(50000).refine(fitsTextColumn, 'Ukuran FAQ melebihi 65.535 byte.').refine((value) => {
  try {
    return faqItemsSchema.safeParse(JSON.parse(value)).success;
  } catch {
    return false;
  }
}, 'FAQ harus berupa daftar pertanyaan dan jawaban yang valid.');
const policyContent = z.string().refine(fitsTextColumn, 'Ukuran kebijakan melebihi 65.535 byte.').refine((value) => {
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed === 'string') return true;
    return Array.isArray(parsed) && policySectionsSchema.safeParse(parsed).success;
  } catch {
    return !/^\s*[[{]/.test(value);
  }
}, 'Kebijakan harus berupa teks atau daftar bagian yang valid.');
const aboutBrandStorySchema = z.object({
  title: z.string().max(120).optional(),
  subtitle: z.string().max(240).optional(),
  story_p1: z.string().trim().min(1).max(2000).optional(),
  story_p2: z.string().max(2000).optional(),
  years_experience: z.string().max(30).optional(),
  image_url: z.string().max(1000).refine((value) => {
    if (!value) return true;
    const path = value.startsWith('/') ? value.slice(1) : value;
    return /^public\/uploads\/[A-Za-z0-9._/-]+$/.test(path) &&
      !path.split('/').some((segment) => !segment || segment === '.' || segment === '..');
  }, 'Foto Tentang Kami harus berasal dari Media Library.').optional(),
  image_alt: z.string().max(300).optional(),
  cta_text: z.string().max(80).optional(),
  cta_target: z.enum(['/products', '/faq', '/links']).optional(),
  values_title: z.string().max(120).optional(),
  values_description: z.string().max(500).optional(),
}).passthrough();
const aboutValuesSchema = z.array(z.object({
  title: z.string().trim().min(1).max(100),
  desc: z.string().trim().min(1).max(1000),
  icon: z.string().max(80).optional(),
}).passthrough()).max(12);
const aboutBrandStoryContent = z.string().max(50000).refine((value) => {
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed === 'string') return parsed.trim().length > 0 && parsed.length <= 2000;
    return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
      aboutBrandStorySchema.safeParse(parsed).success;
  } catch {
    return false;
  }
}, 'Konten Tentang Kami harus berupa cerita terstruktur yang valid.');
const aboutValuesContent = z.string().max(50000).refine((value) => {
  try {
    return aboutValuesSchema.safeParse(JSON.parse(value)).success;
  } catch {
    return false;
  }
}, 'Nilai brand harus berupa daftar yang valid.');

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
    shipping: z.object({ cost: z.number().nonnegative(), region: z.string().trim().min(1).max(100), days: z.number().int().positive() }).optional(),
    returns: z.object({ days: z.number().int().positive() }).optional(),
  })),
  seo_training: z.enum(['allow', 'disallow']).optional(),
  seo_og_image: seo.image.optional(),
  seo_google_verification: z.string().max(255).optional(),
  seo_bing_verification: z.string().max(255).optional(),
  seo_robots_directive: z.enum(['index, follow', 'noindex, follow', 'noindex, nofollow', '']).optional(),
  seo_llms_summary: z.string().max(5000).optional(),
  // Dynamic Content & CMS Settings (CR-0007)
  shipping_options: json(shipping),
  delivery_rules: json(delivery),
  payment_methods_config: json(payments),
  store_bank_accounts: z.string().max(20000).optional(),
  home_trust_stats: z.string().max(20000).optional(),
  home_trust_badges: z.string().max(20000).optional(),
  home_testimonials: z.string().max(50000).optional(),
  store_faqs: faqContent.optional(),
  about_brand_story: aboutBrandStoryContent.optional(),
  about_values: aboutValuesContent.optional(),
  page_returns_content: policyContent.optional(),
  policy_dates: json(z.object({
    returns: z.string().refine(validDate).nullish(),
    shipping: z.string().refine(validDate).nullish(),
    terms: z.string().refine(validDate).nullish(),
    privacy: z.string().refine(validDate).nullish(),
  })),
  page_shipping_content: policyContent.optional(),
  page_terms_content: policyContent.optional(),
  page_privacy_content: policyContent.optional(),
});

module.exports = { settingsSchema };
