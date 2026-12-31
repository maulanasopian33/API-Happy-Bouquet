const cron = require('node-cron');
const { Op } = require('sequelize');
const db = require('../models');
const logger = require('../utils/logger');
const { expirePendingOrder } = require('../services/publicOrderService');

const expirePendingOrders = async () => {
  const orders = await db.PublicOrder.findAll({
    attributes: ['id'],
    where: {
      status: 'pending_payment',
      reservation_expires_at: { [Op.lte]: new Date() },
    },
    order: [['reservation_expires_at', 'ASC']],
    limit: 100,
  });

  let expired = 0;
  for (const order of orders) {
    try {
      if (await expirePendingOrder(order.id)) expired++;
    } catch (error) {
      logger.error('Gagal melepas reservasi stok pesanan kedaluwarsa', {
        orderId: order.id,
        error: error.message,
      });
    }
  }
  return expired;
};

const initPublicOrderWorker = () => {
  cron.schedule('* * * * *', async () => {
    try {
      const expired = await expirePendingOrders();
      await require('../services/orderAlerts').queueReminders();
      if (expired) logger.info(`Reservasi stok kedaluwarsa dilepas: ${expired} pesanan.`);
    } catch (error) {
      logger.error('Gagal memeriksa reservasi pesanan kedaluwarsa', { error: error.message });
    }
  });
  logger.info('Worker kedaluwarsa pesanan publik aktif (setiap menit).');
};

module.exports = { expirePendingOrders, initPublicOrderWorker };
