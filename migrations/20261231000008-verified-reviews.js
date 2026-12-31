'use strict';
module.exports = {
  async up(q,S) {
    await q.createTable('ProductReviews', {
      id:{type:S.INTEGER,autoIncrement:true,primaryKey:true},
      product_id:{type:S.INTEGER,allowNull:false,references:{model:'Products',key:'id'},onDelete:'CASCADE'},
      public_order_id:{type:S.INTEGER,allowNull:false},
      rating:{type:S.INTEGER,allowNull:false}, comment:{type:S.TEXT,allowNull:false},
      state:{type:S.STRING(15),allowNull:false,defaultValue:'pending'},
      moderated_by:S.INTEGER, createdAt:S.DATE, updatedAt:S.DATE,
    });
    await q.addIndex('ProductReviews',['public_order_id','product_id'],{unique:true});
    await q.addIndex('ProductReviews',['product_id','state']);
  },
  async down(q) { await q.dropTable('ProductReviews'); },
};
