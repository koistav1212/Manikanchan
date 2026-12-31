import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { Env, Filters, NavCat, abs, getCategory, getNav, getProduct, getSettings, imgUrl, listProducts } from './lib';
import { Lang } from './i18n';
import { Layout } from './layout';
import { Home } from './pages/home';
import { CartPage, CheckoutPage, Collection, OrderPage, ProductPage } from './pages/shop';
import { NotFound, Policy, Visit, policyExists, policyTitle } from './pages/info';
import { api, googleFeed, metaFeed } from './api';

type App = { Bindings: Env; Variables: { lang: Lang; nav: NavCat[] } };
const app = new Hono<App>();

app.use('*', secureHeaders({ crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: false, xFrameOptions: 'SAMEORIGIN' }));
// Visitors who open the old workers.dev address are sent to the main address (SITE_URL).
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  const main = new URL(c.env.SITE_URL);
  if (c.req.method === 'GET' && url.hostname.endsWith('.workers.dev') && url.hostname !== main.hostname) {
    return c.redirect(main.origin + url.pathname + url.search, 301);
  }
  await next();
});
app.use('*', async (c, next) => {
  c.set('lang', getCookie(c, 'lang') === 'bn' ? 'bn' : 'en');
  // Menu categories come from the database, so a newly published category shows up without a deploy.
  const p = c.req.path;
  c.set('nav', c.req.method === 'GET' && !/^\/(api|media|feeds|assets|brand|img)\//.test(p) && !/\.\w+$/.test(p) ? await getNav(c.env.DB) : []);
  await next();
});

app.route('/api', api);

/* Images uploaded from the admin panel live in Workers KV. The edge cache absorbs repeat views, so KV reads stay low. */
app.get('/media/*', async (c) => {
  const key = decodeURIComponent(c.req.path.slice('/media/'.length));
  if (!key || key.includes('..')) return c.notFound();
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(c.req.raw);
  if (hit) return hit;
  const { value, metadata } = await c.env.MEDIA.getWithMetadata<{ ct?: string }>(key, 'stream');
  if (!value) return c.notFound();
  const res = new Response(value, { headers: { 'content-type': metadata?.ct || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' } });
  c.executionCtx.waitUntil(cache.put(c.req.raw, res.clone()));
  return res;
});

app.get('/lang/:l', (c) => {
  const l = c.req.param('l') === 'bn' ? 'bn' : 'en';
  setCookie(c, 'lang', l, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'Lax' });
  const ref = c.req.header('referer');
  let back = '/';
  try { if (ref && new URL(ref).host === new URL(c.req.url).host) back = new URL(ref).pathname + new URL(ref).search; } catch { /* ignore */ }
  return c.redirect(back);
});

app.get('/', async (c) => {
  const lang = c.get('lang');
  const newest = await listProducts(c.env.DB, { limit: 8 });
  return c.html(
    <Layout nav={c.get('nav')} env={c.env} lang={lang} path="/" page="home" scripts={['/assets/home.js?v=3']}
      title="Manikanchan — Handcrafted Silver-Work Pola & Puja Silver | Alipurduar"
      jsonLd={{ '@context': 'https://schema.org', '@type': 'JewelryStore', name: 'Manikanchan Manufacturing Jewellers', url: abs(c.env, '/'), logo: abs(c.env, '/brand/logo-dark.jpg'), image: abs(c.env, '/img/seed/shop-front.jpg'), telephone: '+' + c.env.WHATSAPP_NUMBER, address: { '@type': 'PostalAddress', streetAddress: 'Newtown', addressLocality: 'Alipurduar', addressRegion: 'West Bengal', postalCode: '736121', addressCountry: 'IN' } }}>
      <Home env={c.env} lang={lang} newest={newest} cats={c.get('nav')} />
    </Layout>,
  );
});

app.get('/collections/:slug', async (c) => {
  const slug = c.req.param('slug');
  const cat = slug === 'new' ? null : await getCategory(c.env.DB, slug);
  const MOVED: Record<string, string> = { pola: 'bangles', puja: 'idol-figures', idols: 'idol-figures', bracelets: 'silver-jewellery' };
  if (slug !== 'new' && !cat) return MOVED[slug] ? c.redirect(`/collections/${MOVED[slug]}`, 301) : c.notFound();
  const lang = c.get('lang');
  const q = c.req.query();
  const f: Filters = {
    tag: q.tag && /^[a-z0-9-]{1,40}$/.test(q.tag) ? q.tag : undefined,
    featured: q.featured === '1' || undefined,
    max_g: Number(q.max_g) > 0 ? Number(q.max_g) : undefined,
    min_g: Number(q.min_g) > 0 ? Number(q.min_g) : undefined,
    ready: q.ready === '1' || q.ready === '0' ? q.ready : undefined,
  };
  const filtered = Object.values(f).some((v) => v !== undefined);
  const products = await listProducts(c.env.DB, { category: slug, sort: 'new', limit: slug === 'new' ? 24 : 120, ...f });
  const title = slug === 'new' ? 'New arrivals' : cat!.name;
  const nc = c.get('nav').find((n) => n.slug === slug);
  return c.html(
    <Layout nav={c.get('nav')} env={c.env} lang={lang} path={`/collections/${slug}`} page="collection" title={`${title} — Manikanchan`} noindex={filtered}
      description={slug === 'new' ? 'New handcrafted silver from the Manikanchan workshop in Alipurduar.' : cat!.blurb || `${cat!.name} handcrafted in silver by Manikanchan, Alipurduar.`}
      image={products[0] ? imgUrl(products[0].image) : undefined}>
      <Collection lang={lang} slug={slug} cat={cat} nav={nc} current={c.req.url} products={products} />
    </Layout>,
  );
});

app.get('/p/:slug', async (c) => {
  const lang = c.get('lang');
  const p = await getProduct(c.env.DB, c.req.param('slug'));
  if (!p) return c.notFound();
  const related = (await listProducts(c.env.DB, { category: p.category, limit: 5 })).filter((r) => r.id !== p.id).slice(0, 4);
  const img = imgUrl(p.images[0]?.key);
  return c.html(
    <Layout nav={c.get('nav')} env={c.env} lang={lang} path={`/p/${p.slug}`} page="product" title={`${p.name} — Manikanchan`}
      description={(p.description || p.name).slice(0, 155)} image={img}
      jsonLd={{
        '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.id, description: p.description,
        image: p.images.map((i) => abs(c.env, imgUrl(i.key))), brand: { '@type': 'Brand', name: 'Manikanchan' }, material: 'Silver',
      }}>
      <ProductPage env={c.env} lang={lang} p={p} related={related} cat={await getCategory(c.env.DB, p.category)} />
    </Layout>,
  );
});

app.get('/cart', (c) => c.redirect('/', 301));

app.get('/checkout', (c) => c.redirect('/', 301));

app.get('/order/:number', async (c) => {
  const o = await c.env.DB.prepare('SELECT * FROM orders WHERE number = ?').bind(c.req.param('number')).first<any>();
  if (!o || o.access_key !== c.req.query('k')) return c.notFound();
  const { results: items } = await c.env.DB.prepare('SELECT product_id, name, price, qty, image FROM order_items WHERE order_id = ?').bind(o.id).all<any>();
  return c.html(
    <Layout nav={c.get('nav')} env={c.env} lang={c.get('lang')} path={`/order/${o.number}`} page="order" title={`Order ${o.number} — Manikanchan`} noindex>
      <OrderPage env={c.env} lang={c.get('lang')} o={o} items={items} />
    </Layout>,
  );
});

app.get('/visit', (c) => c.html(
  <Layout nav={c.get('nav')} env={c.env} lang={c.get('lang')} path="/visit" page="visit" title="Visit our shop in Newtown, Alipurduar — Manikanchan">
    <Visit env={c.env} lang={c.get('lang')} />
  </Layout>,
));

app.get('/policies/:slug', (c) => {
  const slug = c.req.param('slug');
  if (slug !== 'delivery' && ['shipping', 'returns', 'privacy', 'terms'].includes(slug)) return c.redirect('/policies/delivery', 301);
  if (!policyExists(slug)) return c.notFound();
  return c.html(
    <Layout nav={c.get('nav')} env={c.env} lang={c.get('lang')} path={`/policies/${slug}`} page="policy" title={`${policyTitle(slug)} — Manikanchan`}>
      <Policy slug={slug} />
    </Layout>,
  );
});

/* Feeds: point Meta Commerce Manager (Data sources → Data feed → scheduled, hourly) and Google Merchant Center here. */
// Paused while the site runs as a price-free catalogue. Set FEEDS_ENABLED = "1" in wrangler.toml (and enter real prices) to turn them on.
app.use('/feeds/*', async (c, next) => (c.env.FEEDS_ENABLED === '1' ? next() : c.text('Catalogue feeds are paused.', 404)));
app.get('/feeds/meta.csv', async (c) => new Response(await metaFeed(c.env), { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'public, max-age=900' } }));
app.get('/feeds/google.xml', async (c) => new Response(await googleFeed(c.env), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=900' } }));

app.get('/robots.txt', (c) => c.text(`User-agent: *\nDisallow: /cart\nDisallow: /checkout\nDisallow: /order/\nDisallow: /api/\nSitemap: ${abs(c.env, '/sitemap.xml')}\n`));
app.get('/sitemap.xml', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT slug, updated_at FROM products WHERE status = 'live'`).all<{ slug: string; updated_at: number }>();
  const urls = ['/', '/collections/new', ...(await getNav(c.env.DB)).map((n) => `/collections/${n.slug}`), '/visit', ...results.map((r) => `/p/${r.slug}`)];
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${abs(c.env, u)}</loc></url>`).join('')}</urlset>`, 200, { 'content-type': 'application/xml' });
});

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found' }, 404);
  const lang: Lang = getCookie(c, 'lang') === 'bn' ? 'bn' : 'en';
  return c.html(
    <Layout nav={c.get('nav')} env={c.env} lang={lang} path={c.req.path} page="404" title="Page not found — Manikanchan" noindex>
      <NotFound lang={lang} />
    </Layout>, 404,
  );
});

app.onError((err, c) => {
  console.error(err);
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'Something went wrong. Please try again or WhatsApp us.' }, 500);
  return c.text('Something went wrong. Please refresh, or WhatsApp us at +' + c.env.WHATSAPP_NUMBER, 500);
});

export default app;
