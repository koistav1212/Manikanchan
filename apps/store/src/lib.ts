export type Env = {
  FEEDS_ENABLED?: string;
  DB: D1Database;
  MEDIA: KVNamespace;
  ASSETS: Fetcher;
  SITE_URL: string;
  BRAND: string;
  WHATSAPP_NUMBER: string;
  INSTAGRAM_URL: string;
  FACEBOOK_URL: string;
  STORE_ADDRESS: string;
  STORE_MAPS_URL: string;
  STORE_HOURS: string;
  META_PIXEL_ID: string;
  META_GRAPH_VERSION: string;
  META_CAPI_TOKEN?: string;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  OWNER_EMAIL: string;
  FROM_EMAIL: string;
  RESEND_API_KEY?: string;
};

export type Product = {
  id: string; slug: string; name: string; name_bn: string | null; category: string;
  description: string | null; description_bn: string | null; price: number; mrp: number | null;
  weight_g: number | null; purity: string | null; stock: number; tags: string | null;
  status: string; featured: number; published_at: number | null; image?: string | null;
};
export type Image = { key: string; alt: string | null };

export const CATEGORIES: Record<string, { en: string; bn: string; blurb: string; blurb_bn: string }> = {
  pola: { en: 'Silver-Work Pola', bn: 'রুপোর কাজ পলা', blurb: 'Red pola with hand-set silver, made in our workshop.', blurb_bn: 'হাতে বসানো রুপোর কাজের লাল পলা, আমাদের কারখানায় তৈরি।' },
  puja: { en: 'Puja Silver', bn: 'পুজোর রুপো', blurb: 'Kalash, Shiva sets and puja utensils in pure silver.', blurb_bn: 'খাঁটি রুপোর ঘট, শিব সেট ও পুজোর বাসন।' },
  idols: { en: 'Silver Idols', bn: 'রুপোর মূর্তি', blurb: 'Lakshmi, Ganesh and more for your thakur ghor.', blurb_bn: 'ঠাকুরঘরের জন্য লক্ষ্মী, গণেশ ও আরও অনেক।' },
  bracelets: { en: 'Bracelets', bn: 'ব্রেসলেট', blurb: '925 silver bracelets for gifting and daily wear.', blurb_bn: 'উপহার ও রোজ পরার ৯২৫ রুপোর ব্রেসলেট।' },
};

export const inr = (paise: number) =>
  '₹' + Math.round(paise / 100).toLocaleString('en-IN');

export const imgUrl = (key: string | null | undefined) =>
  !key ? '/brand/logo-light.jpg' : key.startsWith('/') || key.startsWith('http') ? key : `/media/${key}`;

export const abs = (env: Env, path: string) => env.SITE_URL.replace(/\/$/, '') + path;

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const uid = (prefix = '') =>
  prefix + crypto.randomUUID().replace(/-/g, '').slice(0, 16);

export const randomKey = () => {
  const b = new Uint8Array(18); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]!));
};

export const orderNumber = () => {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const b = new Uint8Array(5); crypto.getRandomValues(b);
  return 'MK-' + [...b].map((x) => alphabet[x % alphabet.length]).join('');
};

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}
export async function sha256(s: string) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function getSettings(db: D1Database) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  const s: Record<string, string> = {}; for (const r of results) s[r.key] = r.value;
  return {
    shippingFee: Number(s.shipping_fee ?? 79) * 100,
    freeShippingAbove: Number(s.free_shipping_above ?? 999) * 100,
    codEnabled: s.cod_enabled !== '0',
    codAdvance: Number(s.cod_advance ?? 199) * 100,
  };
}

const LIST_SQL = `SELECT p.*, (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
  FROM products p WHERE p.status = 'live'`;

export async function listProducts(db: D1Database, opts: { category?: string; featured?: boolean; limit?: number; sort?: string } = {}) {
  let sql = LIST_SQL; const args: unknown[] = [];
  if (opts.category === 'new') { /* newest across all */ }
  else if (opts.category) { sql += ' AND p.category = ?'; args.push(opts.category); }
  if (opts.featured) sql += ' AND p.featured = 1';
  sql += opts.sort === 'price_asc' ? ' ORDER BY p.price ASC' : opts.sort === 'price_desc' ? ' ORDER BY p.price DESC' : ' ORDER BY p.published_at DESC';
  sql += ' LIMIT ?'; args.push(opts.limit ?? 60);
  const { results } = await db.prepare(sql).bind(...args).all<Product>();
  return results;
}

export async function getProduct(db: D1Database, slug: string) {
  const p = await db.prepare(`SELECT * FROM products WHERE slug = ? AND status = 'live'`).bind(slug).first<Product>();
  if (!p) return null;
  const { results } = await db.prepare('SELECT key, alt FROM product_images WHERE product_id = ? ORDER BY sort, id').bind(p.id).all<Image>();
  return { ...p, images: results };
}

export const isNew = (p: Product) => !!p.published_at && Date.now() / 1000 - p.published_at < 86400 * 21;

export const waLink = (env: Env, text: string) =>
  `https://wa.me/${env.WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
