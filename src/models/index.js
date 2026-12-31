const { Sequelize } = require('sequelize');
const dotenv = require('dotenv');
const { initUser } = require('./User');
const { initMaterial } = require('./Material');
const { initProduct } = require('./Product');
const { initProductCostTemplate } = require('./ProductCostTemplate');
const { initOrder } = require('./Order');
const { initOrderCostItem } = require('./OrderCostItem');
const { initFundAccount } = require('./FundAccount');
const { initFundTransaction } = require('./FundTransaction');
const { initFinancialTaxProfile } = require('./FinancialTaxProfile');
const { initFinancialTaxMapping } = require('./FinancialTaxMapping');
const { initFinancialEvidence } = require('./FinancialEvidence');
const { initFinancialBankImport } = require('./FinancialBankImport');
const { initFinancialBankStatementLine } = require('./FinancialBankStatementLine');
const { initFinancialPeriodClose } = require('./FinancialPeriodClose');
const { initProfitAllocation } = require('./ProfitAllocation');
const { initCategory } = require('./Category');
const { initPromo } = require('./Promo');
const { initHeroBanner } = require('./HeroBanner');
const { initOrderChannel } = require('./OrderChannel');
const { initProductOrderChannel } = require('./ProductOrderChannel');
const { initTiktokGlobalSetting } = require('./TiktokGlobalSetting');
const { initStoreSetting } = require('./StoreSetting');
const { initMediaCreatorTemplate } = require('./MediaCreatorTemplate');
const { initMediaCreatorProject } = require('./MediaCreatorProject');
const { initMediaCreatorOutput } = require('./MediaCreatorOutput');

// Reseller models
const { initReseller } = require('./Reseller');
const { initResellerTierPrice } = require('./ResellerTierPrice');
const { initResellerClient } = require('./ResellerClient');
const { initResellerWhatsappTemplate } = require('./ResellerWhatsappTemplate');
const { initResellerCatalogSetting } = require('./ResellerCatalogSetting');
const { initResellerEarning } = require('./ResellerEarning');
const { initResellerProductVisibility } = require('./ResellerProductVisibility');

// Invoice & Notification models
const { initInvoice } = require('./Invoice');
const { initNotificationTemplate } = require('./NotificationTemplate');
const { initNotificationLog } = require('./NotificationLog');
const { initAnalyticsLog } = require('./AnalyticsLog');
const { initMedia } = require('./Media');
const { initGoogleBusinessSetting } = require('./GoogleBusinessSetting');
const { initGoogleBusinessProduct } = require('./GoogleBusinessProduct');
const { initProductReview } = require('./ProductReview');
const { initSeoEntry } = require('./SeoEntry');
const { initProductAlias } = require('./ProductAlias');
const { initPublicOrder } = require('./PublicOrder');

dotenv.config();

const configData = require('../config/config');

const env = process.env.NODE_ENV || 'development';
const config = configData[env];

const sequelize = config.use_env_variable
  ? new Sequelize(process.env[config.use_env_variable], config)
  : new Sequelize(config.database, config.username, config.password, config);

const User = initUser(sequelize);
const Material = initMaterial(sequelize);
const Category = initCategory(sequelize);
const Product = initProduct(sequelize);
const ProductCostTemplate = initProductCostTemplate(sequelize);
const Order = initOrder(sequelize);
const OrderCostItem = initOrderCostItem(sequelize);
const FundAccount = initFundAccount(sequelize);
const FundTransaction = initFundTransaction(sequelize);
const FinancialTaxProfile = initFinancialTaxProfile(sequelize);
const FinancialTaxMapping = initFinancialTaxMapping(sequelize);
const FinancialEvidence = initFinancialEvidence(sequelize);
const FinancialBankImport = initFinancialBankImport(sequelize);
const FinancialBankStatementLine = initFinancialBankStatementLine(sequelize);
const FinancialPeriodClose = initFinancialPeriodClose(sequelize);
const ProfitAllocation = initProfitAllocation(sequelize);
const Promo = initPromo(sequelize);
const HeroBanner = initHeroBanner(sequelize);
const OrderChannel = initOrderChannel(sequelize);
const ProductOrderChannel = initProductOrderChannel(sequelize);
const TiktokGlobalSetting = initTiktokGlobalSetting(sequelize);

// Initialize Reseller models
const Reseller = initReseller(sequelize);
const ResellerTierPrice = initResellerTierPrice(sequelize);
const ResellerClient = initResellerClient(sequelize);
const ResellerWhatsappTemplate = initResellerWhatsappTemplate(sequelize);
const ResellerCatalogSetting = initResellerCatalogSetting(sequelize);
const ResellerEarning = initResellerEarning(sequelize);
const ResellerProductVisibility = initResellerProductVisibility(sequelize);

// Initialize Invoice & Notification models
const Invoice = initInvoice(sequelize);
const NotificationTemplate = initNotificationTemplate(sequelize);
const NotificationLog = initNotificationLog(sequelize);

// Initialize Analytics models
const AnalyticsLog = initAnalyticsLog(sequelize);

// Initialize Media model
const Media = initMedia(sequelize);

// Initialize Google Business model
const GoogleBusinessSetting = initGoogleBusinessSetting(sequelize);
const GoogleBusinessProduct = initGoogleBusinessProduct(sequelize);
const PublicOrder = initPublicOrder(sequelize);
const ProductReview = initProductReview(sequelize);
Product.hasMany(ProductReview, { as:'reviews',foreignKey:'product_id',onDelete:'CASCADE' });
PublicOrder.hasMany(ProductReview, { as:'reviews',foreignKey:'public_order_id',constraints:false });
const SeoEntry = initSeoEntry(sequelize);
const ProductAlias = initProductAlias(sequelize);
Product.hasMany(ProductAlias, {foreignKey:'product_id', as:'aliases', onDelete:'CASCADE'});

// StoreSetting — key-value data toko (tanpa asosiasi)
const StoreSetting = initStoreSetting(sequelize);

// Media Kreator
const MediaCreatorTemplate = initMediaCreatorTemplate(sequelize);
const MediaCreatorProject = initMediaCreatorProject(sequelize);
const MediaCreatorOutput = initMediaCreatorOutput(sequelize);

// ─── ASOSIASI ────────────────────────────────────────────────────

// Category ←→ Product
Category.hasMany(Product, { foreignKey: 'category_id', as: 'products' });
Product.belongsTo(Category, { foreignKey: 'category_id', as: 'category' });

// Product ←→ ProductCostTemplate
Product.hasMany(ProductCostTemplate, { foreignKey: 'product_id', as: 'costTemplates' });
ProductCostTemplate.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// User (customer) ←→ Order
User.hasMany(Order, { foreignKey: 'customer_id', as: 'orders' });
Order.belongsTo(User, { foreignKey: 'customer_id', as: 'customer' });

// Product ←→ Order
Product.hasMany(Order, { foreignKey: 'product_id', as: 'orders' });
Order.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// Order ←→ OrderCostItem
Order.hasMany(OrderCostItem, { foreignKey: 'order_id', as: 'costItems' });
OrderCostItem.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

// FundAccount ←→ FundTransaction
FundAccount.hasMany(FundTransaction, { foreignKey: 'fund_account_id', as: 'transactions' });
FundTransaction.belongsTo(FundAccount, { foreignKey: 'fund_account_id', as: 'fundAccount' });
FundTransaction.hasMany(FinancialEvidence, {
  foreignKey: 'fund_transaction_id',
  as: 'evidence',
  onDelete: 'CASCADE',
});
FinancialEvidence.belongsTo(FundTransaction, { foreignKey: 'fund_transaction_id', as: 'transaction' });
FundTransaction.belongsTo(FinancialTaxMapping, { foreignKey: 'tax_mapping_id', as: 'taxMapping' });
FinancialTaxMapping.hasMany(FundTransaction, { foreignKey: 'tax_mapping_id', as: 'transactions' });
FinancialBankImport.belongsTo(FundAccount, { foreignKey: 'fund_account_id', as: 'fundAccount' });
FinancialBankImport.hasMany(FinancialBankStatementLine, {
  foreignKey: 'import_id',
  as: 'rows',
  onDelete: 'CASCADE',
});
FinancialBankStatementLine.belongsTo(FinancialBankImport, { foreignKey: 'import_id', as: 'import' });
FinancialBankStatementLine.belongsTo(FundTransaction, {
  foreignKey: 'matched_transaction_id',
  as: 'matchedTransaction',
});

// Order ←→ ProfitAllocation
Order.hasMany(ProfitAllocation, { foreignKey: 'order_id', as: 'profitAllocations' });
ProfitAllocation.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

// FundAccount ←→ ProfitAllocation
FundAccount.hasMany(ProfitAllocation, { foreignKey: 'fund_account_id', as: 'profitAllocations' });
ProfitAllocation.belongsTo(FundAccount, { foreignKey: 'fund_account_id', as: 'fundAccount' });

// Product ←→ OrderChannel (Many-to-Many)
Product.belongsToMany(OrderChannel, {
  through: ProductOrderChannel,
  foreignKey: 'product_id',
  otherKey: 'channel_id',
  as: 'orderChannels'
});
OrderChannel.belongsToMany(Product, {
  through: ProductOrderChannel,
  foreignKey: 'channel_id',
  otherKey: 'product_id',
  as: 'products'
});

// User ←→ TiktokGlobalSetting
User.hasOne(TiktokGlobalSetting, { foreignKey: 'updated_by', as: 'tiktokGlobalSetting' });
TiktokGlobalSetting.belongsTo(User, { foreignKey: 'updated_by', as: 'updater' });

// ─── RESELLER ASSOCIATIONS ───────────────────────────────────────

// User ←→ Reseller
User.hasOne(Reseller, { foreignKey: 'user_id', as: 'reseller' });
Reseller.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// User (Admin) ←→ Reseller (Approved By)
User.hasMany(Reseller, { foreignKey: 'approved_by', as: 'approvedResellers' });
Reseller.belongsTo(User, { foreignKey: 'approved_by', as: 'approver' });

// Reseller ←→ ResellerWhatsappTemplate
Reseller.hasOne(ResellerWhatsappTemplate, { foreignKey: 'reseller_id', as: 'whatsappTemplate' });
ResellerWhatsappTemplate.belongsTo(Reseller, { foreignKey: 'reseller_id', as: 'reseller' });

// Reseller ←→ ResellerCatalogSetting
Reseller.hasOne(ResellerCatalogSetting, { foreignKey: 'reseller_id', as: 'catalogSetting' });
ResellerCatalogSetting.belongsTo(Reseller, { foreignKey: 'reseller_id', as: 'reseller' });

// Reseller ←→ ResellerClient
Reseller.hasMany(ResellerClient, { foreignKey: 'reseller_id', as: 'clients' });
ResellerClient.belongsTo(Reseller, { foreignKey: 'reseller_id', as: 'reseller' });

// Reseller ←→ Order
Reseller.hasMany(Order, { foreignKey: 'reseller_id', as: 'orders' });
Order.belongsTo(Reseller, { foreignKey: 'reseller_id', as: 'reseller' });

// ResellerClient ←→ Order
ResellerClient.hasMany(Order, { foreignKey: 'client_id', as: 'orders' });
Order.belongsTo(ResellerClient, { foreignKey: 'client_id', as: 'client' });

// Reseller ←→ ResellerEarning
Reseller.hasMany(ResellerEarning, { foreignKey: 'reseller_id', as: 'earnings' });
ResellerEarning.belongsTo(Reseller, { foreignKey: 'reseller_id', as: 'reseller' });

// Order ←→ ResellerEarning
Order.hasMany(ResellerEarning, { foreignKey: 'order_id', as: 'resellerEarnings' });
ResellerEarning.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

// Product ←→ ResellerTierPrice
Product.hasMany(ResellerTierPrice, { foreignKey: 'product_id', as: 'tierPrices' });
ResellerTierPrice.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// Product ←→ ResellerProductVisibility
Product.hasOne(ResellerProductVisibility, { foreignKey: 'product_id', as: 'visibility' });
ResellerProductVisibility.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// Product ←→ ResellerEarning
Product.hasMany(ResellerEarning, { foreignKey: 'product_id', as: 'resellerEarnings' });
ResellerEarning.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// ─── INVOICE & NOTIFICATION ASSOCIATIONS ─────────────────────────

// Order ←→ Invoice
Order.hasOne(Invoice, { foreignKey: 'order_id', as: 'invoice' });
Invoice.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
PublicOrder.hasOne(Invoice, { foreignKey: 'public_order_id', as: 'invoice' });
Invoice.belongsTo(PublicOrder, { foreignKey: 'public_order_id', as: 'publicOrder' });

// User ←→ NotificationLog
User.hasMany(NotificationLog, { foreignKey: 'user_id', as: 'notificationLogs' });
NotificationLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// User ←→ Media (uploader)
User.hasMany(Media, { foreignKey: 'uploadedById', as: 'uploadedMedia' });
Media.belongsTo(User, { foreignKey: 'uploadedById', as: 'uploader' });

// User ←→ GoogleBusinessSetting
User.hasOne(GoogleBusinessSetting, { foreignKey: 'updated_by', as: 'googleBusinessSetting' });
GoogleBusinessSetting.belongsTo(User, { foreignKey: 'updated_by', as: 'updater' });

// Media Kreator: template, project, output
MediaCreatorTemplate.belongsTo(Media, { foreignKey: 'watermark_media_id', as: 'watermark' });
MediaCreatorProject.belongsTo(Media, { foreignKey: 'source_media_id', as: 'sourceMedia' });
MediaCreatorProject.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
MediaCreatorProject.hasMany(MediaCreatorOutput, {
  foreignKey: 'project_id',
  as: 'outputs',
  onDelete: 'CASCADE',
});
MediaCreatorOutput.belongsTo(MediaCreatorProject, {
  foreignKey: 'project_id',
  as: 'project',
  onDelete: 'CASCADE',
});
MediaCreatorOutput.belongsTo(MediaCreatorTemplate, { foreignKey: 'template_id', as: 'template' });
MediaCreatorOutput.belongsTo(Media, { foreignKey: 'media_id', as: 'media', onDelete: 'CASCADE' });

// ─────────────────────────────────────────────────────────────────

const db = {
  sequelize,
  Sequelize,
  User,
  Material,
  Category,
  Product,
  ProductCostTemplate,
  Order,
  OrderCostItem,
  FundAccount,
  FundTransaction,
  FinancialTaxProfile,
  FinancialTaxMapping,
  FinancialEvidence,
  FinancialBankImport,
  FinancialBankStatementLine,
  FinancialPeriodClose,
  ProfitAllocation,
  Promo,
  HeroBanner,
  OrderChannel,
  ProductOrderChannel,
  TiktokGlobalSetting,
  Reseller,
  ResellerTierPrice,
  ResellerClient,
  ResellerWhatsappTemplate,
  ResellerCatalogSetting,
  ResellerEarning,
  ResellerProductVisibility,
  Invoice,
  NotificationTemplate,
  NotificationLog,
  AnalyticsLog,
  Media,
  GoogleBusinessSetting,
  GoogleBusinessProduct,
  PublicOrder,
  ProductReview,
  SeoEntry,
  ProductAlias,
  StoreSetting,
  MediaCreatorTemplate,
  MediaCreatorProject,
  MediaCreatorOutput,
};

module.exports = db;
