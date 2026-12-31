import { Hono } from 'hono';
import type { Context } from 'hono';
import { Env, Product, abs, getSettings, hmacHex, imgUrl, inr, orderNumber, randomKey, safeEqual, sha256, uid, waLink } from './lib';

type App = { Bindings: Env };
export const api = new Hono<App>();

const cleanPhone = (s: unknown) => String(s ?? '').replace(/\D/g, '').replace(/^(91|0)(?=[6-9]\d{9}$)/, '');
const str = (s: unknown, max: number) => String(s ?? '').trim().slice(0, max);

/** Fresh prices and stock for cart validation. */
api.get('/products', async (c) => {
  const ids = (c.req.query('ids') || '').split(',').filter(Boolean).slice(0, 30);
  if (!ids.length) return c.json([]);
  const q = `SELECT p.id, p.slug, p.name, p.name_bn, p.price, p.stock, (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
    FROM products p WHERE p.status = 'live' AND p.id IN (${ids.map(() => '?').join(',')})`;
  const { results } = await c.env.DB.prepare(q).bind(...ids).all<Product>();
  return c.json(results.map((p) => ({ ...p, image: imgUrl(p.image) })));
});

/** Create an order. Prices always come from the database, never from the browser. */
api.post('/orders', async (c) => {
  const b = await c.req.json<Record<string, any>>().catch(() => null);
  if (!b) return c.json({ error: 'Invalid request' }, 400);
  const env = c.env;

  const name = str(b.name, 80), phone = cleanPhone(b.phone), email = str(b.email, 120) || null;
  const address1 = str(b.address1, 160), address2 = str(b.address2, 160) || null;
  const city = str(b.city, 60), state = str(b.state, 40) || 'West Bengal', pincode = str(b.pincode, 6);
  const notes = str(b.notes, 300) || null;
  const method = ['prepaid', 'cod', 'whatsapp'].includes(b.method) ? (b.method as string) : 'whatsapp';
  const errors: string[] = [];
  if (name.length < 2) errors.push('name');
  if (!/^[6-9]\d{9}$/.test(phone)) errors.push('phone');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push('email');
  if (address1.length < 5) errors.push('address1');
  if (!city) errors.push('city');
  if (!/^[1-9]\d{5}$/.test(pincode)) errors.push('pincode');
  const rawItems = Array.isArray(b.items) ? b.items.slice(0, 20) : [];
  if (!rawItems.length) errors.push('items');
  if (errors.length) return c.json({ error: 'Please check: ' + errors.join(', '), fields: errors }, 400);

  const qty = new Map<string, number>();
  for (const it of rawItems) {
    const id = String(it?.id || ''); const q = Math.min(10, Math.max(1, Math.floor(Number(it?.qty) || 1)));
    if (id) qty.set(id, (qty.get(id) || 0) + q);
  }
  const ids = [...qty.keys()];
  const { results: products } = await env.DB.prepare(
    `SELECT p.id, p.name, p.price, p.stock, (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
     FROM products p WHERE p.status = 'live' AND p.id IN (${ids.map(() => '?').join(',')})`,
  ).bind(...ids).all<Product>();
  if (products.length !== ids.length) return c.json({ error: 'Some items are no longer available. Please refresh your cart.' }, 409);
  const short = products.filter((p) => p.stock < (qty.get(p.id) || 0));
  if (short.length && method !== 'whatsapp') return c.json({ error: `Only limited stock left for: ${short.map((p) => p.name).join(', ')}. Reduce quantity or order on WhatsApp.` }, 409);

  const s = await getSettings(env.DB);
  const subtotal = products.reduce((a, p) => a + p.price * (qty.get(p.id) || 0), 0);
  const shipping = subtotal >= s.freeShippingAbove ? 0 : s.shippingFee;
  const total = subtotal + shipping;
  const online = !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  if (method === 'prepaid' && !online) return c.json({ error: 'Online payment is not available right now. Choose cash on delivery or WhatsApp.' }, 400);
  if (method === 'cod' && !s.codEnabled) return c.json({ error: 'Cash on delivery is not available.' }, 400);
  const advance = method === 'cod' && online ? Math.min(s.codAdvance, total) : 0;
  const payNow = method === 'prepaid' ? total : advance;

  const utm = b.utm && typeof b.utm === 'object' ? b.utm : {};
  const id = uid('o_'), number = orderNumber(), key = randomKey();
  const customer = await env.DB.prepare(
    `INSERT INTO customers (id, phone, name, email, city, state, pincode, first_source, first_campaign, last_order_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, unixepoch())
     ON CONFLICT(phone) DO UPDATE SET name = excluded.name, email = COALESCE(excluded.email, customers.email),
       city = excluded.city, state = excluded.state, pincode = excluded.pincode, last_order_at = unixepoch()
     RETURNING id`,
  ).bind(uid('c_'), phone, name, email, city, state, pincode, str(utm.utm_source, 40) || null, str(utm.utm_campaign, 80) || null).first<{ id: string }>();

  const stmts = [
    env.DB.prepare(
      `INSERT INTO orders (id, number, access_key, customer_id, status, payment_method, subtotal, shipping, total, advance,
        name, phone, email, address1, address2, city, state, pincode, notes, utm_json, fbp, fbc, client_ip, user_agent)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, number, key, customer?.id ?? null, method, subtotal, shipping, total, advance, name, phone, email, address1, address2, city, state, pincode, notes,
      JSON.stringify(utm).slice(0, 1000), str(b.fbp, 200) || null, str(b.fbc, 300) || null,
      c.req.header('cf-connecting-ip') || null, str(c.req.header('user-agent'), 400) || null),
    ...products.map((p) => env.DB.prepare('INSERT INTO order_items (order_id, product_id, name, price, qty, image) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, p.id, p.name, p.price, qty.get(p.id), imgUrl(p.image))),
  ];
  await env.DB.batch(stmts);

  const orderUrl = `/order/${number}?k=${key}`;
  c.executionCtx.waitUntil(notifyOwner(env, { number, name, phone, city, total, method, lines: products.map((p) => `${p.name} × ${qty.get(p.id)}`) }));
  if (payNow > 0 && online) {
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`) },
      body: JSON.stringify({ amount: payNow, currency: 'INR', receipt: number, notes: { order_id: id, method } }),
    });
    if (!r.ok) {
      console.error('razorpay order failed', r.status, await r.text());
      return c.json({ error: 'Payment could not be started. Please try again or order on WhatsApp.', orderUrl }, 502);
    }
    const ro = await r.json<{ id: string }>();
    await env.DB.prepare('UPDATE orders SET rzp_order_id = ? WHERE id = ?').bind(ro.id, id).run();
    return c.json({
      orderId: id, number, orderUrl,
      razorpay: {
        key: env.RAZORPAY_KEY_ID, order_id: ro.id, amount: payNow, currency: 'INR', name: 'Manikanchan',
        description: method === 'cod' ? `COD advance for ${number}` : `Order ${number}`,
        image: abs(env, '/brand/logo-dark.jpg'), prefill: { name, contact: '+91' + phone, email: email || undefined },
        notes: { order_number: number }, theme: { color: '#1e1d1b' },
      },
    });
  }
  const lines = products.map((p) => `• ${p.name} × ${qty.get(p.id)} = ${inr(p.price * (qty.get(p.id) || 0))}`);
  const text = [`New order ${number}`, ...lines, `Total: ${inr(total)} (${method === 'cod' ? 'COD' : 'pay by link'})`, `${name}, ${phone}`, `${address1}${address2 ? ', ' + address2 : ''}, ${city}, ${state} ${pincode}`].join('\n');
  return c.json({ orderId: id, number, orderUrl, waUrl: method === 'whatsapp' ? waLink(env, text) : null });
});

/** Email the shop owner about every new order (Resend, free tier 3,000 emails/month). */
async function notifyOwner(env: Env, o: { number: string; name: string; phone: string; city: string; total: number; method: string; lines: string[] }) {
  if (!env.RESEND_API_KEY || !env.OWNER_EMAIL || !env.FROM_EMAIL) return;
  const html = `<h2>New order ${o.number}</h2><p><b>${inr(o.total)}</b> · ${o.method.toUpperCase()}</p><ul>${o.lines.map((l) => `<li>${l.replace(/</g, '&lt;')}</li>`).join('')}</ul><p>${o.name.replace(/</g, '&lt;')} · +91 ${o.phone} · ${o.city.replace(/</g, '&lt;')}</p><p>Open the admin panel to confirm.</p>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.FROM_EMAIL, to: env.OWNER_EMAIL.split(',').map((s) => s.trim()), subject: `New order ${o.number} — ${inr(o.total)}`, html }),
  });
  if (!r.ok) console.error('owner email failed', r.status, await r.text());
}

/** Browser callback after Razorpay checkout succeeds. */
api.post('/orders/:id/verify', async (c) => {
  const b = await c.req.json<Record<string, string>>().catch(() => ({} as Record<string, string>));
  const secret = c.env.RAZORPAY_KEY_SECRET;
  if (!secret) return c.json({ error: 'Not configured' }, 400);
  const o = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!o || !o.rzp_order_id || o.rzp_order_id !== b.razorpay_order_id) return c.json({ error: 'Order not found' }, 404);
  const expected = await hmacHex(secret, `${b.razorpay_order_id}|${b.razorpay_payment_id}`);
  if (!safeEqual(expected, String(b.razorpay_signature || ''))) return c.json({ error: 'Payment could not be verified. If money was deducted, WhatsApp us your order number.' }, 400);
  await confirmOrder(c, o, String(b.razorpay_payment_id));
  return c.json({ ok: true, orderUrl: `/order/${o.number}?k=${o.access_key}` });
});

/** Razorpay server-to-server webhook (set the URL to https://your-domain/api/razorpay/webhook, events: payment.captured, order.paid). */
api.post('/razorpay/webhook', async (c) => {
  const secret = c.env.RAZORPAY_WEBHOOK_SECRET;
  const body = await c.req.text();
  if (!secret) return c.text('not configured', 200);
  const sig = c.req.header('x-razorpay-signature') || '';
  if (!safeEqual(await hmacHex(secret, body), sig)) return c.text('bad signature', 400);
  const evt = JSON.parse(body);
  const pay = evt?.payload?.payment?.entity;
  const rzpOrder = pay?.order_id || evt?.payload?.order?.entity?.id;
  if (rzpOrder && (evt.event === 'payment.captured' || evt.event === 'order.paid')) {
    const o = await c.env.DB.prepare('SELECT * FROM orders WHERE rzp_order_id = ?').bind(rzpOrder).first<any>();
    if (o) await confirmOrder(c, o, pay?.id || null);
  }
  return c.text('ok');
});

async function confirmOrder(c: Context<App>, o: any, paymentId: string | null) {
  if (o.status !== 'pending') return; // already handled (verify and webhook can both arrive)
  const paid = o.payment_method === 'cod' ? o.advance : o.total;
  const status = o.payment_method === 'cod' ? 'cod_confirmed' : 'paid';
  const res = await c.env.DB.prepare(`UPDATE orders SET status = ?, paid_amount = ?, rzp_payment_id = ?, updated_at = unixepoch() WHERE id = ? AND status = 'pending'`)
    .bind(status, paid, paymentId, o.id).run();
  if (!res.meta.changes) return;
  const { results: items } = await c.env.DB.prepare('SELECT product_id, qty, price FROM order_items WHERE order_id = ?').bind(o.id).all<{ product_id: string; qty: number; price: number }>();
  await c.env.DB.batch([
    ...items.map((i) => c.env.DB.prepare('UPDATE products SET stock = MAX(stock - ?, 0) WHERE id = ?').bind(i.qty, i.product_id)),
    c.env.DB.prepare('UPDATE customers SET orders_count = orders_count + 1, total_spent = total_spent + ? WHERE id = ?').bind(o.total, o.customer_id),
  ]);
  c.executionCtx.waitUntil(sendPurchaseEvent(c.env, o, items));
}

/** Meta Conversions API. Deduplicates with the browser Pixel through event_id = "order_<id>". */
async function sendPurchaseEvent(env: Env, o: any, items: { product_id: string; qty: number; price: number }[]) {
  if (!env.META_PIXEL_ID || !env.META_CAPI_TOKEN) return;
  const h = async (v?: string | null) => (v ? [await sha256(v.trim().toLowerCase())] : undefined);
  const [first, ...rest] = String(o.name || '').split(/\s+/);
  const data = [{
    event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: `order_${o.id}`, action_source: 'website',
    event_source_url: abs(env, '/checkout'),
    user_data: {
      ph: await h('91' + o.phone), em: await h(o.email), fn: await h(first), ln: await h(rest.join(' ') || null),
      ct: await h(String(o.city || '').replace(/\s/g, '')), st: await h(String(o.state || '').replace(/\s/g, '')), zp: await h(o.pincode), country: await h('in'),
      external_id: await h(o.customer_id), client_ip_address: o.client_ip || undefined, client_user_agent: o.user_agent || undefined,
      fbp: o.fbp || undefined, fbc: o.fbc || undefined,
    },
    custom_data: {
      currency: 'INR', value: o.total / 100, content_type: 'product', order_id: o.number,
      contents: items.map((i) => ({ id: i.product_id, quantity: i.qty, item_price: i.price / 100 })), num_items: items.reduce((a, i) => a + i.qty, 0),
    },
  }];
  const r = await fetch(`https://graph.facebook.com/${env.META_GRAPH_VERSION}/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data }),
  });
  if (r.ok) await env.DB.prepare('UPDATE orders SET capi_sent = 1 WHERE id = ?').bind(o.id).run();
  else console.error('CAPI failed', r.status, await r.text());
}

/* ---------- Catalogue feeds for Meta Commerce Manager and Google Merchant Center ---------- */

const GOOGLE_CAT: Record<string, string> = {
  pola: 'Apparel & Accessories > Jewelry > Bracelets', bracelets: 'Apparel & Accessories > Jewelry > Bracelets',
  puja: 'Religious & Ceremonial > Religious Items', idols: 'Religious & Ceremonial > Religious Items',
};
const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const xml = (s: unknown) => String(s ?? '').replace(/[<>&'"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[ch]!));
const money = (paise: number) => (paise / 100).toFixed(2) + ' INR';

async function feedRows(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT p.*, (SELECT group_concat(key, '|') FROM (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id)) AS imgs
     FROM products p WHERE p.status = 'live' ORDER BY p.published_at DESC LIMIT 5000`,
  ).all<Product & { imgs: string | null }>();
  return results.map((p) => {
    const imgs = (p.imgs || '').split('|').filter(Boolean).map((k) => abs(env, imgUrl(k)));
    const onSale = p.mrp && p.mrp > p.price;
    return {
      id: p.id, title: p.name, description: (p.description || p.name).slice(0, 4900),
      availability: p.stock > 0 ? 'in stock' : 'out of stock', condition: 'new',
      price: money(onSale ? p.mrp! : p.price), sale_price: onSale ? money(p.price) : '',
      link: abs(env, `/p/${p.slug}`), image_link: imgs[0] || abs(env, '/brand/og.jpg'), additional_image_link: imgs.slice(1, 10).join(','),
      brand: 'Manikanchan', google_product_category: GOOGLE_CAT[p.category] || 'Apparel & Accessories > Jewelry', product_type: p.category,
      custom_label_0: p.category, custom_label_1: p.featured ? 'featured' : '', custom_label_2: p.published_at && Date.now() / 1000 - p.published_at < 86400 * 21 ? 'new' : '',
      material: p.purity === '925' ? 'Sterling Silver' : 'Silver', item_group_id: '',
    };
  });
}

export async function metaFeed(env: Env) {
  const rows = await feedRows(env);
  const cols = ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'additional_image_link', 'brand', 'google_product_category', 'product_type', 'material', 'custom_label_0', 'custom_label_1', 'custom_label_2'] as const;
  return [cols.join(','), ...rows.map((r) => cols.map((k) => csvCell(r[k])).join(','))].join('\n');
}

export async function googleFeed(env: Env) {
  const rows = await feedRows(env);
  const items = rows.map((r) => `<item><g:id>${xml(r.id)}</g:id><title>${xml(r.title)}</title><description>${xml(r.description)}</description><link>${xml(r.link)}</link><g:image_link>${xml(r.image_link)}</g:image_link>${r.additional_image_link.split(',').filter(Boolean).map((u) => `<g:additional_image_link>${xml(u)}</g:additional_image_link>`).join('')}<g:availability>${r.availability}</g:availability><g:condition>new</g:condition><g:price>${r.price}</g:price>${r.sale_price ? `<g:sale_price>${r.sale_price}</g:sale_price>` : ''}<g:brand>Manikanchan</g:brand><g:google_product_category>${xml(r.google_product_category)}</g:google_product_category><g:product_type>${xml(r.product_type)}</g:product_type><g:material>${r.material}</g:material><g:identifier_exists>no</g:identifier_exists><g:custom_label_0>${xml(r.custom_label_0)}</g:custom_label_0></item>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Manikanchan</title><link>${xml(abs(env, '/'))}</link><description>Manikanchan catalogue</description>${items}</channel></rss>`;
}
