const { DataTypes: D } = require('sequelize');
const initProductReview = sequelize => sequelize.define('ProductReview', {
  product_id: { type:D.INTEGER, allowNull:false },
  public_order_id: { type:D.INTEGER, allowNull:false },
  rating: { type:D.INTEGER, allowNull:false },
  comment: { type:D.TEXT, allowNull:false },
  state: { type:D.STRING(15), allowNull:false, defaultValue:'pending' },
  moderated_by: D.INTEGER,
}, {indexes:[{ unique:true, fields:['public_order_id','product_id'] }, {fields:['product_id','state']}]});
module.exports = {initProductReview};
