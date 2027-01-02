const { z } = require('zod');
const slots = ['Pagi (09.00–12.00)', 'Siang (13.00–16.00)', 'Sore (17.00–20.00)'];
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const validDate = value => {
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === value;
};
const delivery = z.object({
  holidays: z.array(z.string().refine(validDate)).max(400).default([]),
  cutoff: time.optional(),
  disabled: z.array(z.enum(slots)).max(3).default([]),
  capacity: z.array(z.number().int().min(0).max(9999)).length(3).default([0,0,0]),
});
const option = { name: z.string().trim().min(1).max(150), is_active: z.boolean().optional() };
const unique = rows => new Set(rows.map(r => r.id)).size === rows.length;
const shipping = z.array(z.object({
  ...option, id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  cost: z.number().int().min(0).max(1e9), pickup: z.boolean().optional(),
  zone: z.string().max(200).optional(), description: z.string().max(500).optional(), eta: z.string().max(100).optional(),
}).refine(r => !r.pickup || r.cost === 0)).max(100).refine(unique);
const payment = z.object({
  ...option, id: z.string().trim().min(1).max(100), rate: z.number().min(0).max(1),
  description: z.string().max(500).optional(),
  kind: z.enum(['transfer','cod','manual']).optional(),
}).superRefine((method, ctx) => {
  const label = [method.id, method.name].join(' ').replace(/[_-]/g, ' ');
  const kind = method.kind || (/\bcod\b|bayar di tempat/i.test(label)
    ? 'cod'
    : /transfer|\bbank\b/i.test(label) ? 'transfer' : 'manual');
  if (method.rate === 0 && kind !== 'cod') {
    ctx.addIssue({ code: 'custom', path: ['rate'], message: 'Nominal awal nol hanya berlaku untuk metode COD.' });
  }
});
const payments = z.array(payment).max(30).refine(unique);
const json = schema => z.string().max(20000).transform((value, ctx) => {
  try { return JSON.stringify(schema.parse(JSON.parse(value))); }
  catch { ctx.addIssue({ code:'custom', message:'Periksa isi, batas nilai dan ID unik pengaturan.' }); return z.NEVER; }
}).optional();
module.exports = { slots, time, validDate, delivery, shipping, payments, json };
