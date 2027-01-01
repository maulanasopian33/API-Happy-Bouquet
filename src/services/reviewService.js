const db = require('../models');
const { PublicOrderError } = require('./publicOrderService');
const submit = async ({ number, token, product_id, rating, comment }) => {
  const order = await db.PublicOrder.findOne({ where: { order_number:number } });
  if (!order || order.commerce?.token !== token || order.status !== 'completed' || order.payment_status !== 'paid' ||
      !order.items.some(item => item.product_id === product_id)) {
    throw new PublicOrderError('Ulasan hanya untuk barang yang sudah diterima dan dilunasi.',403);
  }
  const [,created] = await db.ProductReview.findOrCreate({
    where:{ public_order_id:order.id, product_id }, defaults:{rating,comment},
  });
  if (!created) throw new PublicOrderError('Ulasan produk ini sudah diterima.',409);
};
const moderate = async (id, state, actor) => {
  await db.sequelize.transaction(async transaction=>{
    const review=await db.ProductReview.findByPk(id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!review) throw new PublicOrderError('Ulasan tidak ditemukan.',404);
    await review.update({state,moderated_by:actor},{transaction});
    await db.Product.update({updatedAt:new Date()},{where:{id:review.product_id},transaction,silent:false});
  });
};
const queue = (product_id,page=1,pending=false) => db.ProductReview.findAll({
  where:{product_id,...(pending?{state:'pending'}:{})},order:[['id','DESC']],limit:100,offset:(page-1)*100,
});
const published = async product => {
  const where = { product_id:product.id, state:'published' };
  const [summary, reviews] = await Promise.all([
    db.ProductReview.findOne({where,raw:true,attributes:[
      [db.sequelize.fn('AVG',db.sequelize.col('rating')),'average'],
      [db.sequelize.fn('COUNT',db.sequelize.col('id')),'count'],
    ]}),
    db.ProductReview.findAll({where,limit:10,order:[['id','DESC']],attributes:['rating','comment','createdAt']}),
  ]);
  product.setDataValue('rating', Number(summary.average || 0).toFixed(2));
  product.setDataValue('review_count', Number(summary.count));
  product.setDataValue('reviews', reviews);
};
module.exports = {submit,moderate,queue,published};
