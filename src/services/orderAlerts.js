const db = require('../models');
const { Op } = db.Sequelize;
const { broadcastSSE } = require('./notificationService');

// Jangan kirim kode pesanan tamu ke pelanggan atau reseller lain.
async function alertAdmins(order, reminder = false, transaction) {
  const recipients = await db.User.findAll({attributes:['id'],where:{role:['admin','super_admin']},transaction});
  const body = reminder
    ? 'Reservasi ' + order.order_number + ' tersisa kurang dari satu jam. Pelanggan menyetujui pengingat WhatsApp.'
    : 'Pesanan baru ' + order.order_number + ' masuk melalui ' + order.channel + '.';
  for (const user of recipients) {
    const log = await db.NotificationLog.create({
      user_id:user.id, recipient:String(user.id), channel:'in_app', body,
      template_code:reminder ? 'public_order_reminder' : 'public_order_created', status:'sent', sent_at:new Date(),
    }, {transaction});
    const deliver = () => broadcastSSE(user.id,'notification',{id:log.id,body,createdAt:log.createdAt,order_number:order.order_number});
    if (transaction) transaction.afterCommit(deliver);
    else deliver();
  }
  return recipients.length;
}

async function queueReminders(now = new Date()) {
  const candidates = await db.PublicOrder.findAll({
    attributes:['id'],where:{status:'pending_payment',
      reservation_expires_at:{[Op.gt]:now,[Op.lte]:new Date(+now+3600000)},
      'commerce.reminders':true,
      [Op.and]:db.Sequelize.literal("JSON_EXTRACT(commerce, '$.reminder_queued') IS NULL"),
    }, order:[['reservation_expires_at','ASC']],limit:100,
  });
  for (const row of candidates) {
    await db.sequelize.transaction(async transaction=>{
      const order = await db.PublicOrder.findByPk(row.id,{transaction,lock:transaction.LOCK.UPDATE});
      if (!order?.commerce?.reminders || order.commerce.reminder_queued || order.status !== 'pending_payment' ||
          order.reservation_expires_at <= now) return;
      if (await alertAdmins(order,true,transaction)) {
        await order.update({commerce:{...order.commerce,reminder_queued:now.toISOString()}},{transaction});
      }
    });
  }
}
module.exports = {alertAdmins,queueReminders};
