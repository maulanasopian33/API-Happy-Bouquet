'use strict';
module.exports = {
  async up(q,S) {
    await q.addColumn('Products','revision',{type:S.INTEGER,allowNull:false,defaultValue:0});
    await q.addColumn('Products','sku',{type:S.STRING(80),unique:true,allowNull:true});
    await q.addColumn('Products','image_alts',{type:S.JSON,allowNull:true});
    for (const key of ['material_id','quantity']) await q.addColumn('ProductCostTemplates',key,{type:S.INTEGER,allowNull:true});
  },
  async down(q) {
    for (const key of ['material_id','quantity']) await q.removeColumn('ProductCostTemplates',key);
    for (const key of ['image_alts','sku','revision']) await q.removeColumn('Products',key);
  },
};
