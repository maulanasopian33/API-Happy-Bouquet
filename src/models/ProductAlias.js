const { DataTypes: D } = require('sequelize');
const initProductAlias = sequelize => sequelize.define('ProductAlias', {
  slug: { type:D.STRING, primaryKey:true }, product_id:{ type:D.INTEGER, allowNull:false },
}, { tableName:'ProductAliases', timestamps:false });
module.exports = { initProductAlias };
