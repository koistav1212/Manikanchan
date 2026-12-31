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

/* ---------- Categories + menu: read from the database (managed in admin → Categories) ---------- */
export type NavLink = { href: string; en: string; bn: string };
export type NavCat = {
  slug: string; en: string; bn: string; blurb: string; blurb_bn: string; count: number; cover: string;
  styles: NavLink[]; curations: NavLink[]; tiles: { href: string; img: string; caption: string; caption_bn: string }[];
};

const GENERIC_TAGS = new Set(['silver', 'jewellery', 'jewelry', '925', 'handmade', 'handcrafted', 'traditional', 'indian']);
const titleCase = (s: string) => s.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

let navCache: { at: number; data: NavCat[] } | null = null;
/** Categories with at least one live product, plus what the mega menu needs. Cached in the isolate for 60 s. */
export async function getNav(db: D1Database): Promise<NavCat[]> {
  if (navCache && Date.now() - navCache.at < 60_000) return navCache.data;
  const [cats, prods] = await Promise.all([
    db.prepare('SELECT slug, name, name_bn, blurb, blurb_bn, image FROM categories ORDER BY sort, name')
      .all<{ slug: string; name: string; name_bn: string | null; blurb: string | null; blurb_bn: string | null; image: string | null }>(),
    db.prepare(`SELECT p.slug, p.name, p.name_bn, p.category, p.tags, p.featured, p.weight_g, p.stock,
        (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
      FROM products p WHERE p.status = 'live' ORDER BY p.featured DESC, p.published_at DESC`)
      .all<{ slug: string; name: string; name_bn: string | null; category: string; tags: string | null; featured: number; weight_g: number | null; stock: number; image: string | null }>(),
  ]);
  const data: NavCat[] = [];
  for (const ct of cats.results) {
    const ps = prods.results.filter((p) => p.category === ct.slug);
    if (!ps.length) continue;
    const base = `/collections/${ct.slug}`;
    const tagCount = new Map<string, number>();
    const nameWords = new Set(ct.name.toLowerCase().split(/[^a-z]+/));
    for (const p of ps) for (const t of (p.tags || '').split(',').map((x) => x.trim()).filter(Boolean)) {
      if (t === ct.slug || GENERIC_TAGS.has(t) || nameWords.has(t)) continue;
      tagCount.set(t, (tagCount.get(t) || 0) + 1);
    }
    const styles: NavLink[] = [{ href: base, en: `All ${ct.name}`, bn: `সব ${ct.name_bn || ct.name}` },
      ...[...tagCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 9)
        .map(([t]) => ({ href: `${base}?tag=${encodeURIComponent(t)}`, en: titleCase(t), bn: titleCase(t) }))];
    const curations: NavLink[] = [{ href: base, en: 'Latest', bn: 'নতুন' }];
    if (ps.some((p) => p.featured)) curations.push({ href: `${base}?featured=1`, en: 'Bestsellers', bn: 'সেরা পছন্দ' });
    if (ps.some((p) => p.weight_g && p.weight_g < 10)) curations.push({ href: `${base}?max_g=10`, en: 'Light — under 10 g', bn: 'হালকা — ১০ গ্রামের কম' });
    if (ps.some((p) => p.weight_g && p.weight_g >= 25)) curations.push({ href: `${base}?min_g=25`, en: 'Heavy — 25 g and above', bn: 'ভারী — ২৫ গ্রাম ও বেশি' });
    if (ps.some((p) => p.stock > 0)) curations.push({ href: `${base}?ready=1`, en: 'Ready in shop', bn: 'দোকানে তৈরি আছে' });
    if (ps.some((p) => p.stock <= 0)) curations.push({ href: `${base}?ready=0`, en: 'Made to order', bn: 'অর্ডারে তৈরি' });
    const withImg = ps.filter((p) => p.image);
    data.push({
      slug: ct.slug, en: ct.name, bn: ct.name_bn || ct.name, blurb: ct.blurb || '', blurb_bn: ct.blurb_bn || ct.blurb || '', count: ps.length,
      cover: imgUrl(withImg[0]?.image || ct.image),
      styles, curations,
      tiles: withImg.slice(0, 2).map((p) => ({ href: `/p/${p.slug}`, img: imgUrl(p.image), caption: p.name, caption_bn: p.name_bn || p.name })),
    });
  }
  navCache = { at: Date.now(), data };
  return data;
}

/** A category row even when it has no live products yet (for its own page). */
export async function getCategory(db: D1Database, slug: string) {
  return db.prepare('SELECT slug, name, name_bn, blurb, blurb_bn FROM categories WHERE slug = ?').bind(slug)
    .first<{ slug: string; name: string; name_bn: string | null; blurb: string | null; blurb_bn: string | null }>();
}

export type Filters = { tag?: string; featured?: boolean; max_g?: number; min_g?: number; ready?: '1' | '0' };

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

export async function listProducts(db: D1Database, opts: { category?: string; featured?: boolean; limit?: number; sort?: string } & Filters = {}) {
  let sql = LIST_SQL; const args: unknown[] = [];
  if (opts.category === 'new') { /* newest across all */ }
  else if (opts.category) { sql += ' AND p.category = ?'; args.push(opts.category); }
  if (opts.featured) sql += ' AND p.featured = 1';
  if (opts.tag) { sql += " AND (',' || p.tags || ',') LIKE ?"; args.push(`%,${opts.tag},%`); }
  if (opts.max_g) { sql += ' AND p.weight_g < ?'; args.push(opts.max_g); }
  if (opts.min_g) { sql += ' AND p.weight_g >= ?'; args.push(opts.min_g); }
  if (opts.ready === '1') sql += ' AND p.stock > 0';
  if (opts.ready === '0') sql += ' AND p.stock <= 0';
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
