'use strict';
const reference = (S, extra = []) => ({
  type: S.ENUM('order', 'cost_item', 'profit_allocation', 'manual', ...extra), allowNull: false,
});
const payment = (S, extra = []) => ({
  type: S.ENUM('unpaid', 'partial', 'paid', ...extra), allowNull: false, defaultValue: 'unpaid',
});
module.exports = {
  async up(q, S) {
    await q.changeColumn('FundTransactions', 'reference_type', reference(S, ['public_order']));
    await q.changeColumn('PublicOrders', 'payment_status', payment(S, ['refunded']));
    await q.addColumn('PublicOrders', 'commerce', { type: S.JSON, allowNull: true });
    await q.addIndex('PublicOrders', ['delivery_date', 'delivery_slot', 'status'], { name: 'idx_slot' });
  },
  async down(q, S) {
    const [rows] = await q.sequelize.query("SELECT id FROM PublicOrders WHERE commerce IS NOT NULL LIMIT 1");
    if (rows.length) throw new Error('Arsipkan bukti pembayaran dan rekonsiliasi kas sebelum rollback.');
    await q.changeColumn('FundTransactions', 'reference_type', reference(S));
    await q.changeColumn('PublicOrders', 'payment_status', payment(S));
    await q.removeIndex('PublicOrders', 'idx_slot');
    await q.removeColumn('PublicOrders', 'commerce');
  },
};
