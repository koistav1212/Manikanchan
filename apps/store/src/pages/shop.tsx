import { raw } from 'hono/html';
import { Env, Image, NavCat, Product, imgUrl, inr, waLink } from '../lib';
import { Lang, t } from '../i18n';
import { Icon, ProductCard, Trust } from '../layout';

type CatRow = { slug: string; name: string; name_bn: string | null; blurb: string | null; blurb_bn: string | null } | null;

export function Collection({ lang, slug, cat, nav, current, products }: { lang: Lang; slug: string; cat: CatRow; nav?: NavCat; current: string; products: Product[] }) {
  const bn = lang === 'bn';
  const title = slug === 'new' ? t(lang, 'newIn') : bn ? cat!.name_bn || cat!.name : cat!.name;
  const blurb = slug === 'new' ? (bn ? 'আমাদের কারখানা থেকে সদ্য আসা গয়না।' : 'Fresh from our workshop bench.') : (bn ? cat!.blurb_bn || cat!.blurb : cat!.blurb) || '';
  const u = new URL(current);
  const here = u.pathname + u.search;
  const chips = nav ? [...nav.styles, ...nav.curations.slice(1)] : [];
  const active = here !== u.pathname ? chips.find((l) => l.href === here) : undefined;
  return (
    <section class="sec sec--page">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span>{active ? <><a href={u.pathname}>{title}</a><span>/</span><span aria-current="page">{bn ? active.bn : active.en}</span></> : <span aria-current="page">{title}</span>}</nav>
      <header class="page-head">
        <h1>{title}{active ? <small class="page-head__sub"> · {bn ? active.bn : active.en}</small> : null}</h1>
        {blurb && <p>{blurb}</p>}
      </header>
      {chips.length > 1 && (
        <div class="chiprow" role="list" aria-label={bn ? 'ধরন' : 'Styles'}>
          {chips.map((l) => <a role="listitem" href={l.href} class={l.href === here ? 'is-on' : ''} aria-current={l.href === here ? 'page' : undefined}>{bn ? l.bn : l.en}</a>)}
        </div>
      )}
      <div class="toolbar"><span>{products.length} {t(lang, 'pieces')}</span></div>
      {products.length ? (
        <div class="grid">{products.map((p, i) => <ProductCard p={p} lang={lang} eager={i < 4} />)}</div>
      ) : (
        <p class="empty">{bn ? 'শীঘ্রই আসছে। হোয়াটসঅ্যাপে জিজ্ঞাসা করুন।' : 'New pieces coming soon. Ask us on WhatsApp for what is on the bench.'}</p>
      )}
    </section>
  );
}

export function ProductPage({ env, lang, p, related, cat: row }: { env: Env; lang: Lang; p: Product & { images: Image[] }; related: Product[]; cat: CatRow }) {
  const bn = lang === 'bn';
  const name = bn && p.name_bn ? p.name_bn : p.name;
  const desc = bn && p.description_bn ? p.description_bn : p.description;
  const cat = row ? { en: row.name, bn: row.name_bn || row.name } : null;
  const url = env.SITE_URL.replace(/\/$/, '') + '/p/' + p.slug;
  const spec = [p.weight_g ? `${p.weight_g} g` : '', p.purity || ''].filter(Boolean).join(', ');
  const waText = bn ? `নমস্কার, আমি এটি সম্পর্কে জানতে চাই: ${p.name}${spec ? ` (${spec})` : ''}\nআমার পিনকোড: \n${url}` : `Hello Manikanchan, I am interested in: ${p.name}${spec ? ` (${spec})` : ''}\nMy pincode: \n${url}`;
  const wa = waLink(env, waText);
  const stockLine = p.stock > 0 ? t(lang, 'inStock') : t(lang, 'outOfStock');
  const images = p.images.length ? p.images : [{ key: '', alt: name }];
  return (
    <>
      <section class="pdp">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span>{cat && <><a href={`/collections/${p.category}`}>{bn ? cat.bn : cat.en}</a><span>/</span></>}<span aria-current="page">{name}</span></nav>
        <div class="pdp__gallery">
          <div class="pdp__track" tabindex={0} aria-label={bn ? 'ছবি' : 'Photos'}>
            {images.map((im, i) => <img src={imgUrl(im.key)} alt={im.alt || name} width="1000" height="1000" loading={i === 0 ? 'eager' : 'lazy'} fetchpriority={i === 0 ? 'high' : undefined} />)}
          </div>
          {images.length > 1 && <div class="pdp__thumbs">{images.map((im, i) => <button type="button" data-thumb={i} class={i === 0 ? 'is-on' : ''} aria-label={`${bn ? 'ছবি' : 'Photo'} ${i + 1}`}><img src={imgUrl(im.key)} alt="" width="80" height="80" loading="lazy" /></button>)}</div>}
        </div>
        <div class="pdp__info">
          <p class="eyebrow">{cat ? (bn ? cat.bn : cat.en) : ''}</p>
          <h1>{name}</h1>
          <ul class="chips">
            {p.weight_g ? <li>{t(lang, 'weight')}: <b>{p.weight_g} g</b></li> : null}
            {p.purity ? <li>{t(lang, 'purity')}: <b>{p.purity}</b></li> : null}
          </ul>
          <p class={`stock ${p.stock > 0 ? 'stock--in' : 'stock--out'}`}>{stockLine}</p>
          <div class="pdp__actions">
            <a class="btn btn--wa btn--block" href={wa} target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp} {t(lang, 'enquire')}</a>
            <a class="btn btn--outline btn--block" href={`tel:+${env.WHATSAPP_NUMBER}`}>{t(lang, 'callUs')}</a>
            <p class="muted small">{bn ? 'পশ্চিমবঙ্গে ডেলিভারি। পিনকোড জানালে কুরিয়ার চার্জ জানিয়ে দেব; ডেলিভারি নিশ্চিত হলে টাকা দেবেন।' : 'We deliver within West Bengal. Send your pincode and we will tell you the courier charge; pay once delivery is confirmed.'}</p>
          </div>
          <Trust lang={lang} />
          <div class="details">
            <details open><summary>{t(lang, 'details')}</summary><p>{desc}</p></details>
            <details><summary>{t(lang, 'care')}</summary><p>{bn ? 'ব্যবহারের পর নরম কাপড়ে মুছে জিপ ব্যাগে রাখুন। সুগন্ধি ও জল থেকে দূরে রাখুন। রুপো কালো হলে দোকানে এনে বিনামূল্যে পালিশ করিয়ে নিন।' : 'Wipe with a soft cloth after wearing and store in a zip pouch. Keep away from perfume and water. Bring it to the shop any time for a free polish.'}</p></details>
            <details><summary>{t(lang, 'delivery')}</summary><p>{bn ? 'শুধু পশ্চিমবঙ্গে, সাধারণ কুরিয়ারে। পিনকোড অনুযায়ী কুরিয়ার চার্জ লাগবে। ডেলিভারি নিশ্চিত হওয়ার পরে টাকা দিতে পারবেন।' : 'Within West Bengal only, by standard courier. Courier charges apply based on your pincode. Pay after delivery is confirmed.'} <a href="/policies/delivery">{bn ? 'বিস্তারিত' : 'Details'}</a></p></details>
          </div>
        </div>
      </section>
      {related.length > 0 && (
        <section class="sec">
          <div class="sec__head"><h2>{t(lang, 'youMayLike')}</h2></div>
          <div class="grid">{related.map((r) => <ProductCard p={r} lang={lang} />)}</div>
        </section>
      )}
      <div class="buybar">
        <div><b>{spec || (bn ? cat?.bn : cat?.en)}</b><span>{name}</span></div>
        <a class="btn btn--wa" href={wa} target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp} {bn ? 'জিজ্ঞাসা' : 'Enquire'}</a>
      </div>
      {raw(`<script>window.MK_VIEW=${JSON.stringify({ id: p.id })}</script>`)}
    </>
  );
}

export function CartPage({ env, lang }: { env: Env; lang: Lang }) {
  return (
    <section class="sec sec--page cart-page">
      <header class="page-head"><h1>{t(lang, 'cart')}</h1></header>
      <div class="cart" id="cart" data-empty={t(lang, 'emptyCart')} data-continue={t(lang, 'continueShopping')}>
        <div class="cart__items" id="cart-items"><p class="muted">…</p></div>
        <aside class="summary" id="cart-summary" hidden>
          <dl>
            <div><dt>{t(lang, 'subtotal')}</dt><dd id="sum-sub"></dd></div>
            <div><dt>{t(lang, 'shipping')}</dt><dd id="sum-ship"></dd></div>
            <div class="summary__total"><dt>{t(lang, 'total')}</dt><dd id="sum-total"></dd></div>
          </dl>
          <a class="btn btn--primary btn--block" href="/checkout">{t(lang, 'checkout')} {Icon.arrow}</a>
          <a class="btn btn--wa btn--block" id="cart-wa" href={`https://wa.me/${env.WHATSAPP_NUMBER}`} target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp} {lang === 'bn' ? 'হোয়াটসঅ্যাপে অর্ডার করুন' : 'Order on WhatsApp instead'}</a>
          <p class="muted small">{t(lang, 'cod')} · {t(lang, 'freeShip')}</p>
        </aside>
      </div>
    </section>
  );
}

const STATES = ['West Bengal', 'Assam', 'Bihar', 'Jharkhand', 'Odisha', 'Sikkim', 'Meghalaya', 'Tripura', 'Delhi', 'Maharashtra', 'Karnataka', 'Telangana', 'Tamil Nadu', 'Uttar Pradesh', 'Gujarat', 'Rajasthan', 'Other'];

export function CheckoutPage({ env, lang, settings }: { env: Env; lang: Lang; settings: { codEnabled: boolean; codAdvance: number; shippingFee: number; freeShippingAbove: number } }) {
  const bn = lang === 'bn';
  const online = !!env.RAZORPAY_KEY_ID;
  return (
    <section class="sec sec--page checkout">
      <header class="page-head"><h1>{t(lang, 'checkout')}</h1></header>
      <form id="checkout-form" class="checkout__grid" novalidate>
        <div class="checkout__form">
          <fieldset>
            <legend>{bn ? 'যোগাযোগ' : 'Contact'}</legend>
            <label class="field"><span>{bn ? 'পুরো নাম' : 'Full name'}</span><input name="name" autocomplete="name" required minlength={2} maxlength={80} /></label>
            <label class="field"><span>{bn ? 'মোবাইল (হোয়াটসঅ্যাপ)' : 'Mobile (WhatsApp)'}</span><input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" required pattern="[6-9][0-9]{9}" maxlength={10} placeholder="98XXXXXXXX" /><small>{bn ? 'অর্ডারের আপডেট হোয়াটসঅ্যাপে পাঠানো হবে' : 'Order updates are sent on WhatsApp'}</small></label>
            <label class="field"><span>{bn ? 'ইমেল (ঐচ্ছিক)' : 'Email (optional)'}</span><input name="email" type="email" autocomplete="email" maxlength={120} /></label>
          </fieldset>
          <fieldset>
            <legend>{bn ? 'ডেলিভারির ঠিকানা' : 'Delivery address'}</legend>
            <label class="field"><span>{bn ? 'বাড়ি, রাস্তা' : 'House, street'}</span><input name="address1" autocomplete="address-line1" required minlength={5} maxlength={160} /></label>
            <label class="field"><span>{bn ? 'এলাকা, ল্যান্ডমার্ক (ঐচ্ছিক)' : 'Area, landmark (optional)'}</span><input name="address2" autocomplete="address-line2" maxlength={160} /></label>
            <div class="field-row">
              <label class="field"><span>{bn ? 'পিনকোড' : 'Pincode'}</span><input name="pincode" inputmode="numeric" autocomplete="postal-code" required pattern="[1-9][0-9]{5}" maxlength={6} /></label>
              <label class="field"><span>{bn ? 'শহর' : 'City'}</span><input name="city" autocomplete="address-level2" required maxlength={60} /></label>
            </div>
            <label class="field"><span>{bn ? 'রাজ্য' : 'State'}</span><select name="state" autocomplete="address-level1">{STATES.map((s) => <option value={s}>{s}</option>)}</select></label>
            <label class="field"><span>{bn ? 'নোট (ঐচ্ছিক)' : 'Note for us (optional)'}</span><textarea name="notes" rows={2} maxlength={300} placeholder={bn ? 'যেমন: হাতের মাপ ২.৪' : 'e.g. bangle size 2.4, gift wrap'}></textarea></label>
          </fieldset>
          <fieldset class="pay">
            <legend>{bn ? 'পেমেন্ট' : 'Payment'}</legend>
            {online && <label class="pay__opt"><input type="radio" name="method" value="prepaid" checked /><span><b>{bn ? 'অনলাইনে পেমেন্ট' : 'Pay online'}</b><small>UPI · GPay · PhonePe · {bn ? 'কার্ড · নেটব্যাঙ্কিং' : 'Cards · Netbanking'}</small></span></label>}
            {settings.codEnabled && <label class="pay__opt"><input type="radio" name="method" value="cod" checked={!online} /><span><b>{bn ? 'ক্যাশ অন ডেলিভারি' : 'Cash on delivery'}</b><small>{online ? (bn ? `অর্ডার নিশ্চিত করতে এখন ${inr(settings.codAdvance)} দিন, বাকিটা ডেলিভারিতে` : `Pay ${inr(settings.codAdvance)} now to confirm, rest on delivery`) : (bn ? 'আমরা ফোন করে অর্ডার নিশ্চিত করব' : 'We will call you to confirm the order')}</small></span></label>}
            <label class="pay__opt"><input type="radio" name="method" value="whatsapp" checked={!online && !settings.codEnabled} /><span><b>{bn ? 'হোয়াটসঅ্যাপে অর্ডার' : 'Order on WhatsApp'}</b><small>{bn ? 'অর্ডার পাঠান, আমরা চ্যাটে পেমেন্ট লিঙ্ক দেব' : 'Send the order, we share a payment link in chat'}</small></span></label>
          </fieldset>
          <p class="form-error" id="checkout-error" role="alert" hidden></p>
        </div>
        <aside class="summary checkout__summary">
          <h2>{bn ? 'আপনার অর্ডার' : 'Your order'}</h2>
          <ul class="mini" id="co-items"></ul>
          <dl>
            <div><dt>{t(lang, 'subtotal')}</dt><dd id="co-sub"></dd></div>
            <div><dt>{t(lang, 'shipping')}</dt><dd id="co-ship"></dd></div>
            <div class="summary__total"><dt>{t(lang, 'total')}</dt><dd id="co-total"></dd></div>
            <div class="co-now" hidden><dt>{bn ? 'এখন দিতে হবে' : 'Pay now'}</dt><dd id="co-now"></dd></div>
          </dl>
          <button class="btn btn--primary btn--block" type="submit" id="place-order">{bn ? 'অর্ডার করুন' : 'Place order'}</button>
          <p class="muted small">{bn ? 'অর্ডার করে আপনি আমাদের ' : 'By placing the order you agree to our '}<a href="/policies/terms">{bn ? 'শর্তাবলি' : 'terms'}</a>{bn ? ' ও ' : ' and '}<a href="/policies/returns">{bn ? 'রিটার্ন নীতি' : 'returns policy'}</a>{bn ? ' মেনে নিচ্ছেন।' : '.'}</p>
          <Trust lang={lang} />
        </aside>
      </form>
      {raw(`<script>window.MK_SHIP=${JSON.stringify({ fee: settings.shippingFee, free: settings.freeShippingAbove, adv: settings.codAdvance, online })}</script>`)}
      {online && <script src="https://checkout.razorpay.com/v1/checkout.js" defer></script>}
    </section>
  );
}

type OrderRow = { id: string; number: string; status: string; payment_method: string; subtotal: number; shipping: number; total: number; advance: number; paid_amount: number; name: string; phone: string; address1: string; address2: string | null; city: string; state: string; pincode: string; created_at: number };
type ItemRow = { product_id: string; name: string; price: number; qty: number; image: string | null };

export function OrderPage({ env, lang, o, items }: { env: Env; lang: Lang; o: OrderRow; items: ItemRow[] }) {
  const bn = lang === 'bn';
  const confirmed = o.status !== 'pending' && o.status !== 'cancelled';
  const due = o.total - o.paid_amount;
  const waText = [
    `Order ${o.number}`,
    ...items.map((i) => `• ${i.name} × ${i.qty} = ${inr(i.price * i.qty)}`),
    `Total: ${inr(o.total)}${o.paid_amount ? ` (paid ${inr(o.paid_amount)})` : ''}`,
    `${o.name}, ${o.phone}`,
    `${o.address1}${o.address2 ? ', ' + o.address2 : ''}, ${o.city}, ${o.state} ${o.pincode}`,
  ].join('\n');
  const statusText: Record<string, string> = {
    pending: bn ? 'অপেক্ষমাণ — আমরা শীঘ্রই যোগাযোগ করব' : 'Received — we will confirm with you shortly',
    paid: bn ? 'পেমেন্ট হয়েছে' : 'Paid',
    cod_confirmed: bn ? 'নিশ্চিত — বাকি টাকা ডেলিভারিতে' : 'Confirmed — balance on delivery',
    packed: bn ? 'প্যাক হয়েছে' : 'Packed', shipped: bn ? 'পাঠানো হয়েছে' : 'Shipped',
    delivered: bn ? 'ডেলিভারি হয়েছে' : 'Delivered', cancelled: bn ? 'বাতিল' : 'Cancelled',
  };
  return (
    <section class="sec sec--page order">
      <div class="order__hero">
        <img src="/brand/logo-ink.svg" alt="" width="96" height="93" />
        <h1>{confirmed ? (bn ? 'ধন্যবাদ! অর্ডার নিশ্চিত।' : 'Thank you! Your order is confirmed.') : (bn ? 'ধন্যবাদ! অর্ডার পেয়েছি।' : 'Thank you! We have your order.')}</h1>
        <p>{bn ? 'অর্ডার নম্বর' : 'Order number'} <b>{o.number}</b> · <span class={`status status--${o.status}`}>{statusText[o.status] || o.status}</span></p>
        {o.payment_method === 'whatsapp' && o.status === 'pending' && <p>{bn ? 'নিচের বোতাম টিপে অর্ডারটি হোয়াটসঅ্যাপে পাঠান। আমরা পেমেন্ট লিঙ্ক পাঠাব।' : 'Tap below to send this order on WhatsApp. We will reply with a payment link.'}</p>}
        <a class="btn btn--wa" href={waLink(env, waText)} target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp} {o.payment_method === 'whatsapp' && o.status === 'pending' ? (bn ? 'হোয়াটসঅ্যাপে অর্ডার পাঠান' : 'Send order on WhatsApp') : (bn ? 'হোয়াটসঅ্যাপে প্রশ্ন করুন' : 'Questions? WhatsApp us')}</a>
      </div>
      <div class="order__grid">
        <ul class="mini">{items.map((i) => <li><img src={imgUrl(i.image)} alt="" width="64" height="64" /><span>{i.name} × {i.qty}</span><b>{inr(i.price * i.qty)}</b></li>)}</ul>
        <dl class="summary">
          <div><dt>{t(lang, 'subtotal')}</dt><dd>{inr(o.subtotal)}</dd></div>
          <div><dt>{t(lang, 'shipping')}</dt><dd>{o.shipping ? inr(o.shipping) : (bn ? 'ফ্রি' : 'Free')}</dd></div>
          <div class="summary__total"><dt>{t(lang, 'total')}</dt><dd>{inr(o.total)}</dd></div>
          {o.paid_amount > 0 && <div><dt>{bn ? 'দেওয়া হয়েছে' : 'Paid'}</dt><dd>{inr(o.paid_amount)}</dd></div>}
          {o.paid_amount > 0 && due > 0 && <div><dt>{bn ? 'ডেলিভারিতে দিতে হবে' : 'Due on delivery'}</dt><dd>{inr(due)}</dd></div>}
        </dl>
        <address>{o.name}<br />{o.address1}{o.address2 ? <>, {o.address2}</> : null}<br />{o.city}, {o.state} {o.pincode}<br />{o.phone}</address>
      </div>
      <a class="link-arrow" href="/">{t(lang, 'continueShopping')} {Icon.arrow}</a>
      {raw(`<script>window.MK_ORDER=${JSON.stringify({ id: o.id, confirmed, value: o.total / 100, ids: items.map((i) => i.product_id), n: items.reduce((a, i) => a + i.qty, 0) })}</script>`)}
    </section>
  );
}
