const { Model, DataTypes } = require('sequelize');

class PublicOrder extends Model {}

const initPublicOrder = (sequelize) => {
  PublicOrder.init(
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      order_number: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      idempotency_key: { type: DataTypes.STRING(64), allowNull: true, unique: true },
      request_fingerprint: { type: DataTypes.STRING(64), allowNull: true },
      // Data pelanggan (tanpa akun, langsung dari form checkout)
      customer_name: { type: DataTypes.STRING(255), allowNull: false },
      customer_phone: { type: DataTypes.STRING(30), allowNull: false },
      delivery_address: { type: DataTypes.TEXT, allowNull: true },
      delivery_date: { type: DataTypes.DATEONLY, allowNull: true },
      delivery_slot: { type: DataTypes.STRING(100), allowNull: true },
      reservation_expires_at: { type: DataTypes.DATE, allowNull: true },
      notes: { type: DataTypes.TEXT, allowNull: true },
      shipping_option_id: { type: DataTypes.BIGINT, allowNull: true },
      shipping_option_name: { type: DataTypes.STRING(255), allowNull: true },
      subtotal_price: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      shipping_cost: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      payment_method_id: { type: DataTypes.STRING(100), allowNull: true },
      payment_method_name: { type: DataTypes.STRING(255), allowNull: true },
      payment_rate: { type: DataTypes.DECIMAL(5, 4), allowNull: false, defaultValue: 1 },
      amount_due_now: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      remaining_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      paid_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      payment_status: {
        type: DataTypes.ENUM('unpaid', 'partial', 'paid', 'refunded'),
        allowNull: false,
        defaultValue: 'unpaid',
      },
      // Snapshot harga server dan pilihan produk saat pesanan dibuat.
      commerce: { type: DataTypes.JSON, allowNull: true },
      items: { type: DataTypes.JSON, allowNull: false },
      total_price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      payment_type: {
        type: DataTypes.ENUM('dp', 'full'),
        defaultValue: 'dp',
      },
      channel: {
        type: DataTypes.ENUM('Web', 'WhatsApp', 'Shopee', 'TikTok'),
        defaultValue: 'Web',
      },
      status: {
        type: DataTypes.ENUM('pending_payment', 'confirmed', 'in_production', 'completed', 'cancelled'),
        defaultValue: 'pending_payment',
      },
    },
    {
      sequelize,
      tableName: 'PublicOrders',
      indexes: [{ name: 'idx_slot', fields: ['delivery_date', 'delivery_slot', 'status'] }, { name: 'idx_public_orders_reservation_expiry', fields: ['status', 'reservation_expires_at'] }],
    }
  );
  return PublicOrder;
};

module.exports = { initPublicOrder };
module.exports.default = PublicOrder;

