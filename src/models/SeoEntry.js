const { DataTypes: D } = require('sequelize');
const initSeoEntry = sequelize => sequelize.define('SeoEntry', {
  scope: { type:D.STRING(16), allowNull:false },
  target_key: { type:D.STRING(100), allowNull:false },
  title:D.STRING, description:D.TEXT, og_title:D.STRING, og_description:D.TEXT,
  og_image:D.STRING(1000), image_alt:D.STRING, index_policy:D.STRING(24), canonical_path:D.STRING(500),
  updated_by:D.INTEGER,
}, { indexes: [{ unique:true, fields:['scope','target_key'] }] });
module.exports = { initSeoEntry };
