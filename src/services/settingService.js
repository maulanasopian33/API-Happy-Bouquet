const db = require('../models');
const logger = require('../utils/logger');

const StoreSetting = db.StoreSetting;
const policyDefaults = require('../constants/policyDefaults');

// Allowlist key kontrak storefront (composables/useStoreSettings.ts).
// Key di luar daftar ini tidak pernah tampil di respons publik.
const ALLOWED_KEYS = [
  'brand_name',
  'whatsapp_number',
  'email',
  'address',
  'hours',
  'instagram_url',
  'tiktok_url',
  'shopee_url',
  'tiktok_shop_url',
  // SEO & Webmaster Settings (CR-0006)
  'seo_meta_title',
  'seo_meta_description',
  'seo_meta_keywords',
  'seo_canonical_url',
  'seo_profile', 'seo_merchant', 'seo_training', 'seo_title_pattern',
  'seo_og_image',
  'seo_google_verification',
  'seo_bing_verification',
  'seo_robots_directive',
  'seo_llms_summary',
  // Dynamic Content & CMS Settings (CR-0007)
  'shipping_options',
  'delivery_rules',
  'payment_methods_config',
  'store_bank_accounts',
  'home_trust_stats',
  'home_trust_badges',
  'home_testimonials',
  'store_faqs',
  'about_brand_story',
  'about_values',
  'page_returns_content', 'policy_dates',
  'page_shipping_content',
  'page_terms_content',
  'page_privacy_content',
];

const getAllSettings = async (admin = false) => {
  const rows = await StoreSetting.findAll();
  const settings = {};
  for (const row of rows) {
    if (ALLOWED_KEYS.includes(row.key)) settings[row.key] = row.value ?? '';
  }
  for (const [key, content] of Object.entries(policyDefaults)) {
    if (!settings[key]?.trim()) settings[key] = content;
  }
  if (!admin && settings.store_bank_accounts) {
    let banks = [];
    try {
      banks = JSON.parse(settings.store_bank_accounts).filter(b => b.is_active !== false && b.bank_name)
        .map(b => ({ bank_name: String(b.bank_name), is_active: true }));
    } catch { /* Jangan publikasikan konfigurasi rekening yang tidak dapat dibaca. */ }
    settings.store_bank_accounts = JSON.stringify(banks);
  }
  if (admin) settings.policy_templates = policyDefaults;
  else settings.page_seo = await require('./seoService').list('page');
  return settings;
};

// Upsert parsial: hanya key yang dikirim yang disimpan, sisanya tidak tersentuh.
const upsertSettings = async (data) => {
  const entries = Object.entries(data).filter(([key]) => ALLOWED_KEYS.includes(key));
  if (entries.length > 0) {
    const rows = entries.map(([key, value]) => ({ key, value }));
    const dates = rows.find(row => row.key === 'policy_dates');
    const save = transaction => StoreSetting.bulkCreate(rows, { updateOnDuplicate: ['value'], transaction });
    if (dates) {
      await db.sequelize.transaction(async transaction => {
        // Pastikan baris ada dan terkunci juga saat dua halaman pertama kali disimpan bersamaan.
        await StoreSetting.bulkCreate([{ key: dates.key, value: '{}' }], { updateOnDuplicate: ['key'], transaction });
        const current = await StoreSetting.findOne({ where: { key: dates.key }, transaction, lock: transaction.LOCK.UPDATE });
        const merged = JSON.parse(current.value || '{}');
        for (const [page, date] of Object.entries(JSON.parse(dates.value))) {
          if (date === null) delete merged[page];
          else merged[page] = date;
        }
        dates.value = JSON.stringify(merged);
        await save(transaction);
      });
    } else {
      await save();
    }
    logger.info('Pengaturan toko diperbarui', { keys: entries.map(([key]) => key) });
  }
  return getAllSettings(true);
};

module.exports = {
  ALLOWED_KEYS,
  getAllSettings,
  upsertSettings,
};
