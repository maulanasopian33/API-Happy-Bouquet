'use strict';
module.exports = {
  async up(q, S) {
    await q.createTable('SeoEntries', {
      id:{type:S.INTEGER, autoIncrement:true, primaryKey:true},
      scope:{type:S.STRING(16), allowNull:false}, target_key:{type:S.STRING(100), allowNull:false},
      title:S.STRING, description:S.TEXT, og_title:S.STRING, og_description:S.TEXT,
      og_image:S.STRING(1000), image_alt:S.STRING, index_policy:S.STRING(24), canonical_path:S.STRING(500),
      updated_by:S.INTEGER, createdAt:S.DATE, updatedAt:S.DATE,
    });
    await q.addIndex('SeoEntries', ['scope','target_key'], { unique:true });
    await q.createTable('ProductAliases', {
      slug:{type:S.STRING, primaryKey:true},
      product_id:{type:S.INTEGER, allowNull:false, references:{model:'Products',key:'id'},onDelete:'CASCADE'},
    });
  },
  async down(q) {
    await q.dropTable('ProductAliases');
    await q.dropTable('SeoEntries');
  },
};
