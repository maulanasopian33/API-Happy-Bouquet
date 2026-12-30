'use strict';

module.exports = {
  up: (query, S) => query.changeColumn('PublicOrders', 'shipping_option_id', { type: S.BIGINT, allowNull: true }),
  async down(query, S) {
    const [rows] = await query.sequelize.query('SELECT id FROM PublicOrders WHERE shipping_option_id > 2147483647 LIMIT 1');
    if (rows.length) throw new Error('Petakan ID kurir besar sebelum rollback.');
    await query.changeColumn('PublicOrders', 'shipping_option_id', { type: S.INTEGER, allowNull: true });
  },
};
