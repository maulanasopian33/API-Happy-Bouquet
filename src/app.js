const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');

const app = express();

// Trust proxy for express-rate-limit behind Passenger/LSWS/Nginx
app.set('trust proxy', 1);

const { isOriginAllowed, applyCorsHeaders } = require('./utils/cors');

const isProduction = process.env.NODE_ENV === 'production';

// ─── EXPLICIT OPTIONS HANDLER (paling depan!) ───────────────────
// Handle preflight SEBELUM middleware lain (helmet, rate-limit, dll)
app.use((req, res, next) => {
  if (req.method !== 'OPTIONS') return next();

  const origin = req.headers.origin;
  const allowed = isOriginAllowed(origin);

  // Build headers object
  const headers = {};
  if (allowed) {
    if (origin) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Credentials'] = 'true';
    } else {
      headers['Access-Control-Allow-Origin'] = '*';
    }
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] =
      'Content-Type, Authorization, X-Requested-With, Accept, Origin, X-CSRF-Token, Idempotency-Key';
    headers['Access-Control-Max-Age'] = '86400';
  }

  // Gunakan writeHead untuk memastikan headers terkirim
  res.writeHead(204, headers);
  res.end();
});

// ─── CORS Middleware (untuk non-OPTIONS requests) ───────────────
app.use((req, res, next) => {
  applyCorsHeaders(res, req.headers.origin);
  next();
});

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

const { requestLogger } = require('./middlewares/requestLogger');
app.use(requestLogger);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ─── Rate Limiting Granular ──────────────────────────────────────
// 1. Auth Limiter: Mencegah serangan brute-force login
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: {
    status: false,
    message: 'Terlalu banyak percobaan login. Silakan tunggu 15 menit.',
    data: null,
    error: { code: 'AUTH_RATE_LIMIT', message: 'Batas percobaan login terlampaui. Coba lagi dalam 15 menit.' },
  },
});

// 2. Analytics Limiter: Melindungi endpoint pengumpulan telemetri
const analyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: {
    status: false,
    message: 'Batas pelaporan analitik tercapai.',
    data: null,
    error: { code: 'ANALYTICS_RATE_LIMIT', message: 'Rate limit pelaporan telemetri.' },
  },
});

// 3. General Limiter: Browsing produk, katalog, dan operasional normal
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: {
    status: false,
    message: 'Terlalu banyak permintaan. Coba lagi nanti.',
    data: null,
    error: { code: 'RATE_LIMIT', message: 'Terlalu banyak permintaan. Coba lagi nanti.' },
  },
});

app.use('/api/auth/login', authLimiter);
app.use('/api/analytics/collect', analyticsLimiter);
app.use('/api/v1/analytics/collect', analyticsLimiter);
app.use(generalLimiter);

const { csrfGuard } = require('./middlewares/csrfMiddleware');
app.use(csrfGuard);

const authRoutes = require('./routes/authRoutes');
const materialRoutes = require('./routes/materialRoutes');
const adminRoutes = require('./routes/adminRoutes');
const customerRoutes = require('./routes/customerRoutes');
const logRoutes = require('./routes/logRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes = require('./routes/orderRoutes');
const financialRoutes = require('./routes/financialRoutes');
const reportRoutes = require('./routes/reportRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const promoRoutes = require('./routes/promoRoutes');
const heroBannerRoutes = require('./routes/heroBannerRoutes');
const orderChannelRoutes = require('./routes/orderChannelRoutes');
const tiktokRoutes = require('./routes/tiktok.routes');
const googleBusinessRoutes = require('./routes/googleBusiness.routes');
const googleBusinessProductRoutes = require('./routes/googleBusinessProduct.routes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const resellerRoutes = require('./routes/resellerRoutes');
const resellerCatalogRoutes = require('./routes/resellerCatalogRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const mediaRoutes = require('./routes/mediaRoutes');
const mediaCreatorRoutes = require('./routes/mediaCreatorRoutes');
const healthRoutes = require('./routes/healthRoutes');
const cacheRoutes = require('./routes/cacheRoutes');
const settingRoutes = require('./routes/settingRoutes');
const aiRoutes = require('./routes/aiRoutes');
const path = require('path');

// ─── Root API Info & Health Check ───────────────────────────────
app.use('/', healthRoutes);

app.use('/public', express.static(path.join(__dirname, '../public')));

// ─── Routes ─────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/admins', adminRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/financial', financialRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/promos', promoRoutes);
app.use('/api/banners', heroBannerRoutes);
app.use('/api/channels', orderChannelRoutes);
app.use('/api/tiktok', tiktokRoutes);
app.use('/api/google-business', googleBusinessRoutes);
app.use('/api/google-business', googleBusinessProductRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
// Alias: storefront memanggil /api/analytics/collect (kontrak docs/home-api-requirements.md)
app.use('/api/analytics', analyticsRoutes);
app.use('/api', resellerRoutes);
app.use('/api/catalog', resellerCatalogRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/media-creator', mediaCreatorRoutes);
app.use('/api/cache', cacheRoutes);
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/admin/seo', require('./routes/seoRoutes'));
app.use('/api/settings', settingRoutes);
app.use('/api/site-status', require('./routes/siteStatusRoutes'));
app.use('/api/ai', aiRoutes);

// ─── 404 Handler ────────────────────────────────────────────────
app.use((req, res) => {
  const origin = req.headers.origin;
  if (isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.status(404).json({
    status: false,
    message: `Route ${req.method} ${req.originalUrl} tidak ditemukan.`,
    data: null,
    error: {
      code: 'NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} tidak tersedia.`,
      detail: null,
      requestId: req.id || null,
    },
  });
});

// ─── Error Handler ──────────────────────────────────────────────
const { errorHandler } = require('./middlewares/errorHandler');
app.use(errorHandler);

module.exports = app;
