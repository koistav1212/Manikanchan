import { Hono } from 'hono';
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { LoginPage, Page, STATUS_LABEL, catName, date, getCats, img, inr } from './ui';
import { acceptLlamaLicence, tagImage } from './ai';

type Env = {
  DB: D1Database; MEDIA: KVNamespace; AI: Ai; ASSETS: Fetcher;
  STORE_URL: string; WHATSAPP_NUMBER: string; WHATSAPP_TEMPLATE: string; WHATSAPP_TEMPLATE_LANG: string;
  ADMIN_PASSWORD?: string; SESSION_SECRET?: string;
  WHATSAPP_TOKEN?: string; WHATSAPP_PHONE_ID?: string;
};
type App = { Bindings: Env };
const app = new Hono<App>();

/* ---------- helpers ---------- */
const enc = new TextEncoder();
async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const uid = (p: string) => p + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'item';
const rupeesToPaise = (v: unknown) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
const waMe = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

async function settings(db: D1Database) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value])) as Record<string, string>;
}

/* ---------- security & auth ---------- */
app.use('*', secureHeaders({ xFrameOptions: 'DENY', referrerPolicy: 'same-origin' }));

const SESSION_HOURS = 24 * 7;
async function makeSession(env: Env) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  return `${exp}.${await hmac(env.SESSION_SECRET!, 'admin:' + exp)}`;
}
async function validSession(env: Env, v?: string) {
  if (!v || !env.SESSION_SECRET) return false;
  const [exp, sig] = v.split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(env.SESSION_SECRET, 'admin:' + exp));
}
const secureCookie = (c: Context<App>) => new URL(c.req.url).protocol === 'https:';

app.get('/login', (c) => c.html(<LoginPage />));
app.post('/login', async (c) => {
  const env = c.env;
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET || env.ADMIN_PASSWORD.length < 10) {
    return c.html(<LoginPage error="Set ADMIN_PASSWORD (10+ characters) and SESSION_SECRET first. See README." />, 500);
  }
  const form = await c.req.parseBody();
  const given = String(form.password || '');
  // Compare HMACs so timing does not depend on where the strings differ.
  const ok = safeEqual(await hmac(env.SESSION_SECRET, given), await hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD));
  if (!ok) { await new Promise((r) => setTimeout(r, 800)); return c.html(<LoginPage error="Wrong password." />, 401); }
  setCookie(c, 'mk_admin', await makeSession(env), { httpOnly: true, secure: secureCookie(c), sameSite: 'Strict', path: '/', maxAge: SESSION_HOURS * 3600 });
  return c.redirect('/');
});
app.post('/logout', (c) => { deleteCookie(c, 'mk_admin', { path: '/' }); return c.redirect('/login'); });

app.use('*', async (c, next) => {
  if (c.req.path === '/login' || /\.(css|js|svg|png|jpg|ico)$/.test(c.req.path)) return next();
  if (!(await validSession(c.env, getCookie(c, 'mk_admin')))) {
    return c.req.path.startsWith('/api/') ? c.json({ error: 'Signed out. Reload and sign in.' }, 401) : c.redirect('/login');
  }
  // CSRF: state-changing requests must come from this origin.
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origin = c.req.header('origin');
    if (origin && origin !== new URL(c.req.url).origin) return c.text('Bad origin', 403);
  }
  await next();
});

/* ---------- media ---------- */
app.get('/media/*', async (c) => {
  const key = decodeURIComponent(c.req.path.slice(7));
  const { value, metadata } = await c.env.MEDIA.getWithMetadata<{ ct?: string }>(key, 'stream');
  if (!value) return c.notFound();
  return new Response(value, { headers: { 'content-type': metadata?.ct || 'image/jpeg', 'cache-control': 'private, max-age=86400' } });
});
app.get('/store-asset/*', (c) => c.redirect(c.env.STORE_URL.replace(/\/$/, '') + c.req.path.slice('/store-asset'.length)));

/* ---------- dashboard ---------- */
app.get('/', async (c) => {
  const db = c.env.DB;
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const [stats, recent, drafts] = await Promise.all([
    db.prepare(`SELECT
        (SELECT COUNT(*) FROM orders WHERE status = 'pending') AS pending,
        (SELECT COUNT(*) FROM orders WHERE created_at > unixepoch() - 86400) AS today,
        (SELECT COALESCE(SUM(total),0) FROM orders WHERE status NOT IN ('pending','cancelled') AND created_at > ?) AS revenue30,
        (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending','cancelled') AND created_at > ?) AS orders30,
        (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM products WHERE status = 'live') AS live,
        (SELECT COUNT(*) FROM products WHERE status = 'draft') AS drafts`).bind(since, since).first<any>(),
    db.prepare('SELECT id, number, name, total, status, payment_method, created_at FROM orders ORDER BY created_at DESC LIMIT 8').all<any>(),
    db.prepare(`SELECT p.id, p.name, (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image FROM products p WHERE status = 'draft' ORDER BY created_at DESC LIMIT 6`).all<any>(),
  ]);
  return c.html(
    <Page title="Home" path="/">
      <a class="scan-cta" href="/scan">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3.5" /></svg>
        <span><b>Scan new jewellery</b><small>Take photos → AI fills the details → publish</small></span>
      </a>
      <div class="stats">
        <a href="/orders?status=pending" class="stat"><b>{stats.pending}</b><span>Pending orders</span></a>
        <div class="stat"><b>{stats.today}</b><span>Orders, last 24h</span></div>
        <div class="stat"><b>{inr(stats.revenue30)}</b><span>{stats.orders30} confirmed, 30 days</span></div>
        <a href="/customers" class="stat"><b>{stats.customers}</b><span>Customers</span></a>
        <a href="/products?status=live" class="stat"><b>{stats.live}</b><span>Live products</span></a>
        <a href="/products?status=draft" class="stat"><b>{stats.drafts}</b><span>Drafts to review</span></a>
      </div>
      {drafts.results.length > 0 && <>
        <h2>Drafts waiting for you</h2>
        <div class="tiles">{drafts.results.map((p: any) => <a class="tile" href={`/products/${p.id}`}><img src={img(p.image)} alt="" loading="lazy" /><span>{p.name}</span></a>)}</div>
      </>}
      <h2>Latest orders</h2>
      <OrderTable rows={recent.results} />
    </Page>,
  );
});

function OrderTable({ rows }: { rows: any[] }) {
  if (!rows.length) return <p class="muted">No orders yet. Share your product links on Instagram and WhatsApp to get the first one.</p>;
  return (
    <div class="list">
      {rows.map((o) => (
        <a class="row" href={`/orders/${o.id}`}>
          <span><b>{o.number}</b> · {o.name}<small>{date(o.created_at)} · {o.payment_method.toUpperCase()}</small></span>
          <span class="right"><b>{inr(o.total)}</b><em class={`st st--${o.status}`}>{STATUS_LABEL[o.status] || o.status}</em></span>
        </a>
      ))}
    </div>
  );
}

/* ---------- scan & upload ---------- */
app.get('/scan', (c) => c.html(
  <Page title="Scan" path="/scan">
    <h1>Scan new jewellery</h1>
    <p class="muted">Photograph each piece on a plain background in daylight. Photos are resized on your phone before upload. AI writes a draft name, category, tags and description; you add the price and weight, then publish.</p>
    <div class="scan" id="scan">
      <label class="scan__btn">
        <input type="file" accept="image/*" capture="environment" multiple id="scan-input" />
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        <b>Take photo</b>
      </label>
      <label class="scan__btn scan__btn--alt">
        <input type="file" accept="image/*" multiple id="pick-input" />
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m3 16 5-5 4 4 3-3 6 6" /><circle cx="15.5" cy="8.5" r="1.5" /></svg>
        <b>Choose from gallery</b>
      </label>
      <label class="check"><input type="checkbox" id="same-piece" /> All selected photos are the <b>same piece</b> (one product, many angles)</label>
    </div>
    <div class="uploads" id="uploads" aria-live="polite"></div>
  </Page>,
));

app.post('/api/upload', async (c) => {
  const form = await c.req.formData();
  const file = form.get('image') as unknown as File | null;
  const thumb = form.get('thumb') as unknown as File | null;
  const productId = String(form.get('product_id') || '');
  if (!file || typeof file === 'string' || !file.type.startsWith('image/')) return c.json({ error: 'No image' }, 400);
  if (file.size > 8 * 1024 * 1024) return c.json({ error: 'Image too large (max 8 MB)' }, 413); // KV values may be up to 25 MB
  const d = new Date();
  const key = `p/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.jpg`;
  await c.env.MEDIA.put(key, await file.arrayBuffer(), { metadata: { ct: file.type || 'image/jpeg' } });

  if (productId) {
    const exists = await c.env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first();
    if (!exists) return c.json({ error: 'Product not found' }, 404);
    const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM product_images WHERE product_id = ?').bind(productId).first<{ n: number }>();
    await c.env.DB.prepare('INSERT INTO product_images (product_id, key, sort) VALUES (?, ?, ?)').bind(productId, key, n?.n ?? 0).run();
    return c.json({ productId, key, added: true });
  }

  const s = await settings(c.env.DB);
  const aiBytes = new Uint8Array(await (thumb && typeof thumb !== 'string' ? thumb : file).arrayBuffer());
  const draft = await tagImage(c.env.AI, aiBytes, s.ai_model || 'auto', await getCats(c.env.DB));
  const id = uid('p_');
  const slug = `${slugify(draft.name)}-${id.slice(-5)}`;
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO products (id, slug, name, name_bn, category, description, price, purity, stock, tags, status, ai_json)
      VALUES (?, ?, ?, ?, ?, ?, 0, '925', 1, ?, 'draft', ?)`)
      .bind(id, slug, draft.name, draft.name_bn, draft.category, draft.description, draft.tags.join(','), JSON.stringify(draft)),
    c.env.DB.prepare('INSERT INTO product_images (product_id, key, alt, sort) VALUES (?, ?, ?, 0)').bind(id, key, draft.name),
  ]);
  return c.json({ productId: id, key, name: draft.name, category: draft.category, tags: draft.tags, ai: draft.model !== 'none' });
});

/* ---------- products ---------- */
app.get('/products', async (c) => {
  const status = ['draft', 'live', 'archived'].includes(c.req.query('status') || '') ? c.req.query('status')! : '';
  const q = (c.req.query('q') || '').trim();
  let sql = `SELECT p.id, p.name, p.price, p.stock, p.status, p.category, (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image FROM products p WHERE 1=1`;
  const args: unknown[] = [];
  if (status) { sql += ' AND p.status = ?'; args.push(status); }
  if (q) { sql += ' AND (p.name LIKE ? OR p.tags LIKE ?)'; args.push(`%${q}%`, `%${q}%`); }
  sql += ' ORDER BY p.status = \'draft\' DESC, p.updated_at DESC LIMIT 300';
  const [{ results }, cats] = await Promise.all([c.env.DB.prepare(sql).bind(...args).all<any>(), getCats(c.env.DB)]);
  return c.html(
    <Page title="Products" path="/products">
      <div class="bar">
        <h1>Products</h1>
        <a class="btn" href="/scan">+ Scan</a>
      </div>
      <form class="filters" method="get">
        <input type="search" name="q" value={q} placeholder="Search name or tag" />
        <select name="status" onchange="this.form.submit()">
          <option value="">All</option>
          {['draft', 'live', 'archived'].map((s) => <option value={s} selected={s === status}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
      </form>
      <div class="list">
        {results.map((p) => (
          <a class="row row--img" href={`/products/${p.id}`}>
            <img src={img(p.image)} alt="" loading="lazy" width="56" height="56" />
            <span><b>{p.name}</b><small>{catName(cats, p.category)} · stock {p.stock}</small></span>
            <span class="right"><b>{p.price ? inr(p.price) : '—'}</b><em class={`st st--${p.status}`}>{p.status}</em></span>
          </a>
        ))}
        {!results.length && <p class="muted">Nothing here yet.</p>}
      </div>
    </Page>,
  );
});

app.get('/products/:id', async (c) => {
  const p = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!p) return c.notFound();
  const { results: images } = await c.env.DB.prepare('SELECT id, key FROM product_images WHERE product_id = ? ORDER BY sort, id').bind(p.id).all<any>();
  const s = await settings(c.env.DB);
  const cats = await getCats(c.env.DB);
  const storeLink = `${c.env.STORE_URL.replace(/\/$/, '')}/p/${p.slug}`;
  const flash = c.req.query('saved') ? (p.status === 'live' ? 'Saved. It is live on the store.' : 'Saved as draft.') : undefined;
  return c.html(
    <Page title={p.name} path="/products" flash={flash}>
      <div class="bar">
        <h1>{p.name}</h1>
        <em class={`st st--${p.status}`}>{p.status}</em>
      </div>
      {p.status === 'live' && <p><a href={storeLink} target="_blank" rel="noopener">View on store ↗</a> · <button type="button" class="link" data-copy={storeLink}>Copy link for Instagram / WhatsApp</button></p>}
      <div class="gallery" data-product={p.id}>
        {images.map((im: any, i: number) => (
          <figure>
            <img src={img(im.key)} alt="" loading="lazy" />
            <figcaption>
              {i === 0 ? <span class="tag">Cover</span> : <form method="post" action={`/products/${p.id}/images/${im.id}/cover`}><button class="link">Make cover</button></form>}
              <form method="post" action={`/products/${p.id}/images/${im.id}/delete`} data-confirm="Remove this photo?"><button class="link danger">Remove</button></form>
            </figcaption>
          </figure>
        ))}
        <label class="addimg"><input type="file" accept="image/*" multiple data-add-images={p.id} /><span>+ Add photos</span></label>
      </div>
      <form method="post" action={`/products/${p.id}`} class="form" id="pform">
        <label>Name (English)<input name="name" value={p.name} required maxlength={80} /></label>
        <label>Name (Bengali, optional)<input name="name_bn" value={p.name_bn || ''} maxlength={80} lang="bn" /></label>
        <div class="grid2">
          <label>Category <a class="small" href="/categories">manage</a><select name="category">{cats.map((ct) => <option value={ct.slug} selected={ct.slug === p.category}>{ct.name}</option>)}<option value="other" selected={p.category === 'other' || !cats.some((ct) => ct.slug === p.category)}>Other (not shown in the menu)</option></select></label>
          <label>Purity<select name="purity">{['925', '999', '92.5 + lacquer', 'Silver plated'].map((v) => <option selected={v === p.purity}>{v}</option>)}</select></label>
        </div>
        <div class="grid3">
          <label>Silver weight (g)<input name="weight_g" type="number" step="0.01" min="0" inputmode="decimal" value={p.weight_g ?? ''} id="weight" /></label>
          <label>Price ₹ (optional, never shown on the store)<input name="price" type="number" step="1" min="0" inputmode="numeric" value={p.price ? p.price / 100 : ''} id="price" /></label>
          <label>MRP ₹ (optional)<input name="mrp" type="number" step="1" min="0" inputmode="numeric" value={p.mrp ? p.mrp / 100 : ''} /></label>
        </div>
        <p class="hint">
          <button type="button" class="link" id="suggest" data-rate={s.silver_rate_per_g || '95'} data-making={s.making_per_g || '18'}>Suggest price from weight</button>
          <span class="muted"> (silver ₹{s.silver_rate_per_g}/g + making ₹{s.making_per_g}/g, for your own reference — change in Settings)</span>
        </p>
        <div class="grid2">
          <label>Stock<input name="stock" type="number" min="0" step="1" inputmode="numeric" value={p.stock} /></label>
          <label class="check check--inline"><input type="checkbox" name="featured" value="1" checked={!!p.featured} /> Featured on home page</label>
        </div>
        <label>Tags (comma separated)<input name="tags" value={p.tags || ''} placeholder="pola, bridal, floral" /></label>
        <label>Description (English)<textarea name="description" rows={4} maxlength={1500}>{p.description || ''}</textarea></label>
        <label>Description (Bengali, optional)<textarea name="description_bn" rows={3} maxlength={1500} lang="bn">{p.description_bn || ''}</textarea></label>
        <div class="actions">
          {p.status !== 'live'
            ? <button class="btn" name="action" value="publish">Publish to store</button>
            : <button class="btn" name="action" value="save">Save</button>}
          {p.status !== 'live' && <button class="btn btn--ghost" name="action" value="save">Save draft</button>}
          {p.status === 'live' && <button class="btn btn--ghost" name="action" value="unpublish">Unpublish</button>}
          <button class="btn btn--ghost" name="action" value="retag" formnovalidate>Re-run AI</button>
        </div>
      </form>
      <form method="post" action={`/products/${p.id}/delete`} data-confirm="Delete this product and its photos? This cannot be undone." class="danger-zone">
        <button class="link danger">Delete product</button>
      </form>
    </Page>,
  );
});

app.post('/products/:id', async (c) => {
  const id = c.req.param('id');
  const f = await c.req.parseBody();
  const action = String(f.action || 'save');
  const p = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<any>();
  if (!p) return c.notFound();

  if (action === 'retag') {
    const im = await c.env.DB.prepare('SELECT key FROM product_images WHERE product_id = ? ORDER BY sort, id LIMIT 1').bind(id).first<{ key: string }>();
    const obj = im && !im.key.startsWith('/') ? await c.env.MEDIA.get(im.key, 'arrayBuffer') : null;
    if (obj) {
      const s = await settings(c.env.DB);
      const d = await tagImage(c.env.AI, new Uint8Array(obj), s.ai_model || 'auto', await getCats(c.env.DB));
      if (d.model !== 'none') {
        await c.env.DB.prepare('UPDATE products SET name = ?, category = ?, tags = ?, description = ?, ai_json = ?, updated_at = unixepoch() WHERE id = ?')
          .bind(d.name, d.category, d.tags.join(','), d.description, JSON.stringify(d), id).run();
      }
    }
    return c.redirect(`/products/${id}?saved=1`);
  }

  const price = rupeesToPaise(f.price);
  const cats = await getCats(c.env.DB);
  const mrp = f.mrp ? rupeesToPaise(f.mrp) : null;
  const name = String(f.name || p.name).trim().slice(0, 80);
  let status = p.status;
  if (action === 'publish') status = 'live';
  if (action === 'unpublish') status = 'draft';
  // First publish: rebuild the web address from the final name (drafts start with the AI or placeholder name).
  const slug = status === 'live' && !p.published_at ? `${slugify(name)}-${id.slice(-5)}` : p.slug;
  const tags = String(f.tags || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 15).join(',');
  await c.env.DB.prepare(`UPDATE products SET slug = ?, name = ?, name_bn = ?, category = ?, purity = ?, weight_g = ?, price = ?, mrp = ?, stock = ?, featured = ?, tags = ?,
      description = ?, description_bn = ?, status = ?, published_at = CASE WHEN ? = 'live' AND published_at IS NULL THEN unixepoch() ELSE published_at END, updated_at = unixepoch()
      WHERE id = ?`).bind(
    slug, name, String(f.name_bn || '').trim() || null, cats.some((ct) => ct.slug === String(f.category)) ? String(f.category) : 'other', String(f.purity || '925'),
    f.weight_g ? Number(f.weight_g) : null, price, mrp && mrp > price ? mrp : null, Math.max(0, Math.floor(Number(f.stock) || 0)), f.featured ? 1 : 0, tags,
    String(f.description || '').slice(0, 1500), String(f.description_bn || '').slice(0, 1500) || null, status, status, id,
  ).run();
  return c.redirect(`/products/${id}?saved=1`);
});

app.post('/products/:id/images/:img/cover', async (c) => {
  const { id, img: imgId } = c.req.param();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE product_images SET sort = sort + 1 WHERE product_id = ?').bind(id),
    c.env.DB.prepare('UPDATE product_images SET sort = 0 WHERE id = ? AND product_id = ?').bind(imgId, id),
  ]);
  return c.redirect(`/products/${id}`);
});
app.post('/products/:id/images/:img/delete', async (c) => {
  const { id, img: imgId } = c.req.param();
  const im = await c.env.DB.prepare('SELECT key FROM product_images WHERE id = ? AND product_id = ?').bind(imgId, id).first<{ key: string }>();
  if (im) {
    if (!im.key.startsWith('/')) await c.env.MEDIA.delete(im.key);
    await c.env.DB.prepare('DELETE FROM product_images WHERE id = ?').bind(imgId).run();
  }
  return c.redirect(`/products/${id}`);
});
app.post('/products/:id/delete', async (c) => {
  const id = c.req.param('id');
  const { results } = await c.env.DB.prepare('SELECT key FROM product_images WHERE product_id = ?').bind(id).all<{ key: string }>();
  const keys = results.map((r) => r.key).filter((k) => !k.startsWith('/'));
  await Promise.all(keys.map((k) => c.env.MEDIA.delete(k)));
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM product_images WHERE product_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id),
  ]);
  return c.redirect('/products');
});

/* ---------- orders ---------- */
/* ---------- Categories: a category shows in the store menu and home strip once it has a live product ---------- */
app.get('/categories', async (c) => {
  const [cats, counts] = await Promise.all([
    getCats(c.env.DB),
    c.env.DB.prepare(`SELECT category, SUM(status = 'live') AS live, SUM(status = 'draft') AS draft FROM products GROUP BY category`).all<{ category: string; live: number; draft: number }>(),
  ]);
  const n = (slug: string) => counts.results.find((r) => r.category === slug) || { live: 0, draft: 0 };
  const other = n('other');
  return c.html(
    <Page title="Categories" path="/categories" flash={c.req.query('saved') ? 'Saved. The store menu updates within a minute.' : c.req.query('err') || undefined}>
      <div class="bar"><h1>Categories</h1></div>
      <p class="muted">A category appears in the store's top menu, its drop-down and the home-page category strip as soon as it has at least one <b>live</b> product. Lower order numbers come first.</p>
      <div class="list">
        {cats.map((ct) => (
          <a class="row row--img" href={`/categories/${ct.slug}`}>
            <img src={img(ct.image)} alt="" loading="lazy" width="56" height="56" />
            <span><b>{ct.name}</b><small>/collections/{ct.slug} · order {ct.sort}</small></span>
            <span class="right"><b>{n(ct.slug).live} live</b><em class={`st st--${n(ct.slug).live ? 'live' : 'draft'}`}>{n(ct.slug).live ? 'in menu' : 'hidden'}</em></span>
          </a>
        ))}
        {other.live + other.draft > 0 && <a class="row" href="/products?q="><span><b>Other (hidden)</b><small>{other.live} live and {other.draft} draft products without a menu category; open them and pick a category</small></span></a>}
      </div>
      <h2>Add a category</h2>
      <CatForm />
    </Page>,
  );
});

function CatForm({ ct }: { ct?: { slug: string; name: string; name_bn: string | null; blurb: string | null; blurb_bn: string | null; sort: number } }) {
  return (
    <form method="post" action={ct ? `/categories/${ct.slug}` : '/categories'} class="form">
      <div class="grid2">
        <label>Name (English)<input name="name" value={ct?.name || ''} required maxlength={40} placeholder="e.g. Anklets" /></label>
        <label>Name (Bengali, optional)<input name="name_bn" value={ct?.name_bn || ''} maxlength={40} lang="bn" placeholder="e.g. নূপুর" /></label>
      </div>
      <label>One-line description (optional)<input name="blurb" value={ct?.blurb || ''} maxlength={140} placeholder="Shown on the category page" /></label>
      <label>Description in Bengali (optional)<input name="blurb_bn" value={ct?.blurb_bn || ''} maxlength={140} lang="bn" /></label>
      <div class="grid2">
        <label>Menu order<input name="sort" type="number" min="0" max="999" value={ct?.sort ?? 100} /></label>
        <label>Web address<input value={ct ? `/collections/${ct.slug}` : 'made from the name'} disabled /></label>
      </div>
      <button class="btn">{ct ? 'Save category' : 'Add category'}</button>
    </form>
  );
}

const catFields = (f: Record<string, unknown>) => ({
  name: String(f.name || '').trim().slice(0, 40),
  name_bn: String(f.name_bn || '').trim().slice(0, 40) || null,
  blurb: String(f.blurb || '').trim().slice(0, 140) || null,
  blurb_bn: String(f.blurb_bn || '').trim().slice(0, 140) || null,
  sort: Math.max(0, Math.min(999, Math.floor(Number(f.sort) || 100))),
});

app.post('/categories', async (c) => {
  const v = catFields(await c.req.parseBody());
  const slug = slugify(v.name).slice(0, 40);
  if (!v.name || ['new', 'other', 'all'].includes(slug)) return c.redirect('/categories?err=' + encodeURIComponent('Choose a different name.'));
  const exists = await c.env.DB.prepare('SELECT 1 FROM categories WHERE slug = ?').bind(slug).first();
  if (exists) return c.redirect('/categories?err=' + encodeURIComponent('A category with that name already exists.'));
  await c.env.DB.prepare('INSERT INTO categories (slug, name, name_bn, blurb, blurb_bn, sort) VALUES (?, ?, ?, ?, ?, ?)').bind(slug, v.name, v.name_bn, v.blurb, v.blurb_bn, v.sort).run();
  return c.redirect('/categories?saved=1');
});

app.get('/categories/:slug', async (c) => {
  const ct = await c.env.DB.prepare('SELECT * FROM categories WHERE slug = ?').bind(c.req.param('slug')).first<any>();
  if (!ct) return c.notFound();
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE category = ?').bind(ct.slug).first<{ n: number }>();
  return c.html(
    <Page title={ct.name} path="/categories">
      <p><a href="/categories">← Categories</a></p>
      <h1>{ct.name}</h1>
      <CatForm ct={ct} />
      <p class="muted">Cover photo: the newest featured product in this category is used automatically (tick “Featured” on a product to choose it).</p>
      {n?.n ? <p class="muted">{n.n} product(s) use this category. Move them to another category before deleting it.</p>
        : <form method="post" action={`/categories/${ct.slug}/delete`} data-confirm={`Delete the category “${ct.name}”?`}><button class="btn btn--ghost danger">Delete category</button></form>}
    </Page>,
  );
});

app.post('/categories/:slug', async (c) => {
  const v = catFields(await c.req.parseBody());
  if (!v.name) return c.redirect(`/categories/${c.req.param('slug')}`);
  await c.env.DB.prepare('UPDATE categories SET name = ?, name_bn = ?, blurb = ?, blurb_bn = ?, sort = ? WHERE slug = ?').bind(v.name, v.name_bn, v.blurb, v.blurb_bn, v.sort, c.req.param('slug')).run();
  return c.redirect('/categories?saved=1');
});

app.post('/categories/:slug/delete', async (c) => {
  const slug = c.req.param('slug');
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE category = ?').bind(slug).first<{ n: number }>();
  if (n?.n) return c.redirect('/categories?err=' + encodeURIComponent('Move its products to another category first.'));
  await c.env.DB.prepare('DELETE FROM categories WHERE slug = ?').bind(slug).run();
  return c.redirect('/categories?saved=1');
});

app.get('/orders', async (c) => {
  const status = c.req.query('status') || '';
  const { results } = status && STATUS_LABEL[status]
    ? await c.env.DB.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 300').bind(status).all<any>()
    : await c.env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 300').all<any>();
  return c.html(
    <Page title="Orders" path="/orders">
      <div class="bar"><h1>Orders</h1><a class="btn btn--ghost" href="/orders.csv">Export CSV</a></div>
      <nav class="chips">
        <a href="/orders" class={!status ? 'on' : ''}>All</a>
        {Object.entries(STATUS_LABEL).map(([k, v]) => <a href={`/orders?status=${k}`} class={status === k ? 'on' : ''}>{v}</a>)}
      </nav>
      <OrderTable rows={results} />
    </Page>,
  );
});

app.get('/orders/:id', async (c) => {
  const o = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!o) return c.notFound();
  const { results: items } = await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(o.id).all<any>();
  const due = o.total - o.paid_amount;
  const utm = (() => { try { return JSON.parse(o.utm_json || '{}'); } catch { return {}; } })();
  const orderLink = `${c.env.STORE_URL.replace(/\/$/, '')}/order/${o.number}?k=${o.access_key}`;
  const msg = (status: string) => {
    const first = String(o.name).split(' ')[0];
    const lines: Record<string, string> = {
      pending: `Namaskar ${first}, thank you for your Manikanchan order ${o.number} (${inr(o.total)}). Please confirm your address and we will dispatch it.`,
      paid: `Namaskar ${first}, we have received your payment for order ${o.number}. We are packing it now.`,
      cod_confirmed: `Namaskar ${first}, your COD order ${o.number} is confirmed. ${due > 0 ? `Please keep ${inr(due)} ready at delivery.` : ''}`,
      packed: `Namaskar ${first}, your order ${o.number} is packed and will ship soon.`,
      shipped: `Namaskar ${first}, your order ${o.number} has shipped.${o.tracking ? ` Tracking: ${o.tracking}` : ''}`,
      delivered: `Namaskar ${first}, your order ${o.number} is delivered. We hope you love it! Please share a photo with us 🙏`,
      cancelled: `Namaskar ${first}, your order ${o.number} has been cancelled. Any advance paid will be refunded within 7 working days.`,
    };
    return `${lines[status] || ''}\nOrder details: ${orderLink}`;
  };
  const apiReady = !!(c.env.WHATSAPP_TOKEN && c.env.WHATSAPP_PHONE_ID);
  return c.html(
    <Page title={o.number} path="/orders" flash={c.req.query('sent') ? `WhatsApp ${c.req.query('sent') === 'ok' ? 'message sent' : 'send failed — use the button to send from your phone'}.` : c.req.query('saved') ? 'Order updated.' : undefined}>
      <div class="bar"><h1>{o.number}</h1><em class={`st st--${o.status}`}>{STATUS_LABEL[o.status]}</em></div>
      <p class="muted">{date(o.created_at)} · {o.payment_method.toUpperCase()}{utm.utm_source ? ` · from ${utm.utm_source}${utm.utm_campaign ? ' / ' + utm.utm_campaign : ''}` : ''}</p>
      <div class="card">
        <h2>{o.name}</h2>
        <p><a href={`tel:+91${o.phone}`}>+91 {o.phone}</a>{o.email ? <> · <a href={`mailto:${o.email}`}>{o.email}</a></> : null}</p>
        <address>{o.address1}{o.address2 ? `, ${o.address2}` : ''}<br />{o.city}, {o.state} {o.pincode}</address>
        {o.notes && <p class="note">Note: {o.notes}</p>}
        <a class="btn btn--wa" href={waMe(o.phone, msg(o.status))} target="_blank" rel="noopener">WhatsApp customer</a>
      </div>
      <div class="card">
        <ul class="items">{items.map((i: any) => <li><img src={img(i.image?.replace(/^\/media\//, ''))} alt="" width="48" height="48" /><span>{i.name} × {i.qty}</span><b>{inr(i.price * i.qty)}</b></li>)}</ul>
        <dl class="totals">
          <div><dt>Subtotal</dt><dd>{inr(o.subtotal)}</dd></div>
          <div><dt>Shipping</dt><dd>{inr(o.shipping)}</dd></div>
          <div><dt>Total</dt><dd><b>{inr(o.total)}</b></dd></div>
          <div><dt>Paid online</dt><dd>{inr(o.paid_amount)}</dd></div>
          {due > 0 && <div><dt>To collect</dt><dd><b>{inr(due)}</b></dd></div>}
          {o.rzp_payment_id && <div><dt>Razorpay</dt><dd><code>{o.rzp_payment_id}</code></dd></div>}
        </dl>
      </div>
      <form method="post" action={`/orders/${o.id}`} class="form card">
        <h2>Update</h2>
        <div class="grid2">
          <label>Status<select name="status">{Object.entries(STATUS_LABEL).map(([k, v]) => <option value={k} selected={k === o.status}>{v}</option>)}</select></label>
          <label>Tracking / AWB<input name="tracking" value={o.tracking || ''} placeholder="Shiprocket / India Post AWB" /></label>
        </div>
        <label>Amount received ₹ (for COD / WhatsApp orders)<input name="paid" type="number" min="0" step="1" value={o.paid_amount / 100} /></label>
        <label class="check"><input type="checkbox" name="notify" value="1" checked={apiReady} disabled={!apiReady} /> Send WhatsApp update automatically {apiReady ? `(template “${c.env.WHATSAPP_TEMPLATE}”)` : '(set up WhatsApp Cloud API in Settings)'}</label>
        <button class="btn">Save</button>
      </form>
    </Page>,
  );
});

app.post('/orders/:id', async (c) => {
  const id = c.req.param('id');
  const f = await c.req.parseBody();
  const o = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<any>();
  if (!o) return c.notFound();
  const status = STATUS_LABEL[String(f.status)] ? String(f.status) : o.status;
  const paid = Math.max(0, rupeesToPaise(f.paid));
  await c.env.DB.prepare('UPDATE orders SET status = ?, tracking = ?, paid_amount = ?, updated_at = unixepoch() WHERE id = ?')
    .bind(status, String(f.tracking || '').slice(0, 80) || null, paid, id).run();
  let sent = '';
  if (f.notify && status !== o.status && c.env.WHATSAPP_TOKEN && c.env.WHATSAPP_PHONE_ID) {
    sent = (await sendWhatsAppTemplate(c.env, o.phone, [String(o.name).split(' ')[0], o.number, STATUS_LABEL[status]])) ? 'ok' : 'fail';
  }
  return c.redirect(`/orders/${id}?${sent ? 'sent=' + sent : 'saved=1'}`);
});

/** WhatsApp Cloud API template message. The template must be approved in WhatsApp Manager with 3 body variables: name, order number, status. */
async function sendWhatsAppTemplate(env: Env, phone: string, params: string[]) {
  const r = await fetch(`https://graph.facebook.com/v23.0/${env.WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: '91' + phone, type: 'template',
      template: { name: env.WHATSAPP_TEMPLATE, language: { code: env.WHATSAPP_TEMPLATE_LANG || 'en' }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] },
    }),
  });
  if (!r.ok) console.error('whatsapp send failed', r.status, await r.text());
  return r.ok;
}

const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map((r) => cols.map((k) => cell(r[k])).join(','))].join('\n');
};
app.get('/orders.csv', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT number, datetime(created_at, 'unixepoch', '+5 hours', '+30 minutes') AS created_ist, status, payment_method, total/100.0 AS total, paid_amount/100.0 AS paid,
      name, phone, email, address1, address2, city, state, pincode, tracking, json_extract(utm_json, '$.utm_source') AS source, json_extract(utm_json, '$.utm_campaign') AS campaign
    FROM orders ORDER BY created_at DESC`).all<any>();
  return new Response(csv(results), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="manikanchan-orders.csv"' } });
});

/* ---------- customers (CRM) ---------- */
const CUSTOMER_SQL = `SELECT c.id, c.name, c.phone, c.email, c.city, c.first_source, c.created_at,
    COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.status NOT IN ('pending','cancelled') THEN o.total END), 0) AS spent, MAX(o.created_at) AS last_order
  FROM customers c LEFT JOIN orders o ON o.customer_id = c.id`;
app.get('/customers', async (c) => {
  const q = (c.req.query('q') || '').trim();
  const { results } = q
    ? await c.env.DB.prepare(`${CUSTOMER_SQL} WHERE c.name LIKE ? OR c.phone LIKE ? OR c.city LIKE ? GROUP BY c.id ORDER BY last_order DESC LIMIT 300`).bind(`%${q}%`, `%${q}%`, `%${q}%`).all<any>()
    : await c.env.DB.prepare(`${CUSTOMER_SQL} GROUP BY c.id ORDER BY last_order DESC LIMIT 300`).all<any>();
  return c.html(
    <Page title="Customers" path="/customers">
      <div class="bar"><h1>Customers</h1><a class="btn btn--ghost" href="/customers.csv">Export CSV</a></div>
      <form class="filters" method="get"><input type="search" name="q" value={q} placeholder="Name, phone or city" /></form>
      <p class="muted small">Export the CSV to build a Meta Custom Audience (repeat buyers) and Lookalike audience for ads.</p>
      <div class="list">
        {results.map((u) => (
          <div class="row">
            <span><b>{u.name || '—'}</b><small>{u.city || ''} · {u.first_source || 'direct'} · since {date(u.created_at).split(',')[0]}</small></span>
            <span class="right"><b>{inr(u.spent)}</b><small>{u.orders} order{u.orders === 1 ? '' : 's'}</small>
              <a class="mini-wa" href={waMe(u.phone, `Namaskar ${String(u.name || '').split(' ')[0]}, `)} target="_blank" rel="noopener" aria-label={`WhatsApp ${u.name}`}>WhatsApp</a></span>
          </div>
        ))}
        {!results.length && <p class="muted">No customers yet.</p>}
      </div>
    </Page>,
  );
});
app.get('/customers.csv', async (c) => {
  const { results } = await c.env.DB.prepare(`${CUSTOMER_SQL} GROUP BY c.id ORDER BY spent DESC`).all<any>();
  const rows = results.map((u: any) => ({ name: u.name, phone: '+91' + u.phone, email: u.email || '', city: u.city || '', country: 'IN', orders: u.orders, value: (u.spent / 100).toFixed(2), first_source: u.first_source || '' }));
  return new Response(csv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="manikanchan-customers.csv"' } });
});

/* ---------- settings ---------- */
const SETTING_KEYS = ['silver_rate_per_g', 'making_per_g', 'shipping_fee', 'free_shipping_above', 'cod_enabled', 'cod_advance', 'ai_model'] as const;
app.get('/settings', async (c) => {
  const s = await settings(c.env.DB);
  const store = c.env.STORE_URL.replace(/\/$/, '');
  const ok = (v: unknown) => (v ? <em class="st st--live">connected</em> : <em class="st st--draft">not set</em>);
  return c.html(
    <Page title="Settings" path="/settings" flash={c.req.query('saved') ? 'Settings saved.' : c.req.query('licence') ? 'Llama licence accepted. AI tagging will now use Llama 3.2 Vision.' : undefined}>
      <h1>Settings</h1>
      <form method="post" action="/settings" class="form card">
        <h2>Pricing & delivery</h2>
        <div class="grid2">
          <label>Today’s silver rate ₹/g<input name="silver_rate_per_g" type="number" step="0.01" value={s.silver_rate_per_g} /></label>
          <label>Making charge ₹/g<input name="making_per_g" type="number" step="0.01" value={s.making_per_g} /></label>
          <label>Shipping fee ₹<input name="shipping_fee" type="number" value={s.shipping_fee} /></label>
          <label>Free shipping above ₹<input name="free_shipping_above" type="number" value={s.free_shipping_above} /></label>
          <label>COD advance ₹ (charged online)<input name="cod_advance" type="number" value={s.cod_advance} /></label>
          <label>Cash on delivery<select name="cod_enabled"><option value="1" selected={s.cod_enabled !== '0'}>On</option><option value="0" selected={s.cod_enabled === '0'}>Off</option></select></label>
        </div>
        <label>AI model for scanning<select name="ai_model"><option value="auto" selected={s.ai_model !== 'llama'}>Automatic: Llama 4 Scout, then Mistral Small 3.1</option><option value="llama" selected={s.ai_model === 'llama'}>Llama 3.2 Vision first (needs licence below)</option></select></label>
        <button class="btn">Save settings</button>
      </form>
      <div class="card">
        <h2>Catalogue feeds for ads</h2>
        <p class="muted"><b>Paused for now.</b> Meta and Google need a price for every product, so these addresses return "paused" until you enter real prices and set <code>FEEDS_ENABLED = "1"</code> in the store's wrangler.toml.</p>
        <p>Add these as <b>scheduled data feeds (hourly)</b> so every product you publish appears in your Meta catalogue (Instagram Shop, Advantage+ catalogue ads) and Google Merchant Center automatically.</p>
        <p><b>Meta Commerce Manager:</b><br /><code>{store}/feeds/meta.csv</code> <button class="link" data-copy={`${store}/feeds/meta.csv`}>Copy</button></p>
        <p><b>Google Merchant Center:</b><br /><code>{store}/feeds/google.xml</code> <button class="link" data-copy={`${store}/feeds/google.xml`}>Copy</button></p>
      </div>
      <div class="card">
        <h2>Connections</h2>
        <ul class="conn">
          <li>WhatsApp Cloud API {ok(c.env.WHATSAPP_TOKEN && c.env.WHATSAPP_PHONE_ID)}</li>
          <li>Workers AI {ok(c.env.AI)}</li>
        </ul>
        <p class="muted small">Razorpay keys, the Meta Pixel / Conversions API token and new-order emails (Resend) are set on the storefront Worker. See README → “Go live”.</p>
      </div>
      <form method="post" action="/settings/llama-licence" class="card" data-confirm="This accepts Meta's Llama 3.2 Community License and Acceptable Use Policy for your Cloudflare account. Continue?">
        <h2>Llama 3.2 Vision licence</h2>
        <p class="muted">Llama 3.2 Vision describes jewellery more accurately. Meta requires the account owner to accept its licence once. Read it at <a href="https://www.llama.com/llama3_2/license/" target="_blank" rel="noopener">llama.com/llama3_2/license</a>, then press the button.</p>
        <button class="btn btn--ghost">I accept the Llama 3.2 licence</button>
      </form>
    </Page>,
  );
});
app.post('/settings', async (c) => {
  const f = await c.req.parseBody();
  const stmts = SETTING_KEYS.filter((k) => f[k] !== undefined).map((k) =>
    c.env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, String(f[k]).slice(0, 20)));
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.redirect('/settings?saved=1');
});
app.post('/settings/llama-licence', async (c) => {
  try { await acceptLlamaLicence(c.env.AI); } catch (e) { return c.html(<Page title="Error" path="/settings" flash={`Could not reach Workers AI: ${(e as Error).message}`}><a href="/settings">← Back</a></Page>, 502); }
  await c.env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('ai_model', 'llama') ON CONFLICT(key) DO UPDATE SET value = 'llama'`).run();
  return c.redirect('/settings?licence=1');
});

app.notFound((c) => c.html(<Page title="Not found" path=""><h1>Not found</h1><a href="/">← Home</a></Page>, 404));
app.onError((err, c) => { console.error(err); return c.req.path.startsWith('/api/') ? c.json({ error: err.message }, 500) : c.text('Error: ' + err.message, 500); });

export default app;
