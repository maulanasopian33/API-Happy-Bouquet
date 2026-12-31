const { z } = require('zod');
const { time } = require('./commerce');
const text = n => z.string().trim().max(n).regex(/^[^<>]*$/);
const pages = ['home','products','about','contact','faq','promo','shipping','terms','privacy','returns',
  'blog','links','tracking','checkout','account','wishlist','maintenance'];
const privatePages = ['tracking','checkout','account','wishlist','maintenance'];
const https = s => {
  if (!s) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch { return false; }
};
const image = text(1000).refine(https);
const origin = text(500).refine(s => !s || (https(s) && new URL(s).origin === s.replace(/\/$/, '')));
const profile = z.object({
  locality:text(100).optional(), province:text(100).optional(), postal_code:text(12).optional(),
  latitude:z.number().min(-90).max(90).optional(), longitude:z.number().min(-180).max(180).optional(),
  maps:text(1000).refine(https).optional(), areas:z.array(text(100)).max(50).optional(),
  days:z.array(z.enum(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])).max(7).optional(),
  opens:time.optional(), closes:time.optional(),
  schedule:z.array(z.object({
    day:z.enum(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']),
    opens:time, closes:time,
  }).refine(s=>s.opens < s.closes)).max(7).refine(rows=>new Set(rows.map(r=>r.day)).size===rows.length).optional(),
}).refine(p => (p.latitude == null) === (p.longitude == null) &&
  (!p.days?.length || (p.opens && p.closes && p.opens < p.closes)));
const entry = z.object({
  title:text(255), description:text(1000), og_title:text(255), og_description:text(1000),
  og_image:image, image_alt:text(255), index_policy:z.enum(['','index','noindex']),
  canonical_path:text(500).regex(/^(?:\/(?:[a-z0-9_-]+(?:\/[a-z0-9_-]+)*)?)?$/),
}).partial().strict();
module.exports = { pages, privatePages, entry, origin, image, profile };
