const { z } = require('zod');
const { entry } = require('./seo');

const label = z.string().trim().min(1,'Lengkapi nama atau keterangan.').max(255);
const number = z.union([z.number(), z.string().trim().regex(/^-?\d+(\.\d{1,2})?$/).transform(Number)]);
const amount = number.pipe(z.number().min(-9999999999999).max(9999999999999).multipleOf(0.01));
const positive = amount.refine(n=>n>0,'Harga harus lebih dari nol.');
const count = number.pipe(z.number().int().min(0,'Jumlah tidak boleh negatif.').max(2147483647));
const id = count.refine(n=>n>0,'Gunakan bilangan bulat positif.');
const bool = z.union([z.boolean(),z.enum(['true','false']).transform(v=>v==='true')]);
const sku = z.string().trim().max(80).optional().nullable();
const https = z.url({protocol:/^https$/}).refine(v=>{
  const u = new URL(v);
  return !u.username && !u.password;
});
const photo = z.string().trim().max(255).refine(v=>!v ||
  (/^\/?public\/uploads\/[^\\]+$/i.test(v) && !v.includes('..')) || https.safeParse(v).success,
  'Gunakan foto dari Media atau tautan HTTPS.');
const json = schema => z.preprocess(value=>{
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
},schema);
const optionId = z.string().trim().min(1).max(100).optional();
const size = z.object({
  id:optionId, name:label.optional(), label:label.optional(), priceModifier:amount.default(0),
  stems:z.string().max(255).optional(), diameter:z.string().max(255).optional(),
  sku, stock:count.optional(), photo_url:photo.optional().nullable(),
}).passthrough().refine(v=>v.name || v.label,'Isi nama pilihan.');
const variants = z.object({
  kind:z.enum(['flower','money','package','other']).nullish(),
  individual:z.boolean().optional(),
  sizes:z.array(size).max(100).optional(),
  wrappings:z.array(z.object({id:optionId,name:label,color:z.string().regex(/^#[0-9a-f]{6}$/i).optional()}).passthrough()).max(100).optional(),
  addons:z.array(z.object({id:optionId,name:label,price:amount.refine(v=>v>=0),active:z.boolean().optional()}).passthrough()).max(100).optional(),
}).passthrough();
const pairs = z.array(z.object({label,value:label}).passthrough()).max(100).optional();
const specifications = z.object({
  composition:pairs,dimensions:pairs,
  careInstructions:z.array(z.object({step:id,title:label,description:z.string().trim().min(1).max(2000)}).passthrough()).max(100).optional(),
}).passthrough();
const costTemplateSchema = z.object({
  id:id.optional(),name:label,cost_type:z.enum(['material','labor','overhead']),amount:positive,
  material_id:id.nullish(),quantity:id.nullish(),
}).refine(c=>!c.material_id && !c.quantity || c.cost_type==='material' && c.material_id && c.quantity,
  'Pilih bahan dan isi jumlahnya.');
const channels = z.array(z.object({
  channel_id:id,store_url:z.union([z.literal(''),https]).nullish(),
})).max(100);
const createProductSchema = z.object({
  name:label.min(3,'Nama produk minimal 3 karakter.'),description:z.string().max(15000).nullish(),
  slug:z.string().trim().max(255).regex(/^(?![0-9]+$)[a-z0-9]+(?:-[a-z0-9]+)*$/,'Gunakan huruf kecil, angka dan tanda hubung.').optional(),
  price:positive, sku, is_active:bool.optional(),category_id:id.nullish(),type:z.enum(['ready','preorder']).optional(),
  preorder_duration:id.nullish(),stock:count.optional(),expected_stock:count.optional(),expected_sizes:z.record(z.string(),count).optional(),revision:count.optional(),
  photo_url:photo.nullish(), gallery_urls:json(z.array(photo).max(40).nullable()).optional(),
  image_alts:json(z.record(photo,z.string().trim().max(255))).optional(),
  variants:json(variants.nullable()).optional(),specifications:json(specifications.nullable()).optional(),
  seo:json(entry.nullable()).optional(), costTemplates:json(z.array(costTemplateSchema).max(300)).optional(),
  channelEntries:json(channels).optional(),gbp_post:bool.optional(),gbp_location:z.string().regex(/^accounts\/\d+\/locations\/\d+$/).nullish(),
});
const updateProductSchema = createProductSchema.partial();
module.exports = {createProductSchema,updateProductSchema,costTemplateSchema,channels};
