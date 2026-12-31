import { Env } from '../lib';
import { Lang, t } from '../i18n';
import { Icon } from '../layout';

export function Visit({ env, lang }: { env: Env; lang: Lang }) {
  const bn = lang === 'bn';
  const q = encodeURIComponent('Manikanchan Manufacturing Jewellers, ' + env.STORE_ADDRESS);
  return (
    <section class="sec sec--page visit">
      <header class="page-head"><h1>{t(lang, 'visitTitle')}</h1><p>{t(lang, 'visitBody')}</p></header>
      <div class="visit__grid">
        <img src="/img/seed/shop-front.jpg" alt={bn ? 'মণিকাঞ্চনের দোকান' : 'Manikanchan shopfront'} width="864" height="1152" />
        <div>
          <h2>Manikanchan Manufacturing Jewellers</h2>
          <address>{env.STORE_ADDRESS}</address>
          <p>{bn ? 'খোলা থাকে:' : 'Open:'} {env.STORE_HOURS}</p>
          <div class="step__cta">
            <a class="btn btn--primary" href={env.STORE_MAPS_URL} target="_blank" rel="noopener" data-track="FindLocation">{Icon.pin} {t(lang, 'directions')}</a>
            <a class="btn btn--ghost" href={`tel:+${env.WHATSAPP_NUMBER}`} data-track="Contact">{Icon.phone} {t(lang, 'callUs')}</a>
          </div>
          <iframe class="map" title="Map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${q}&output=embed`}></iframe>
        </div>
      </div>
    </section>
  );
}

const POLICIES: Record<string, { title: string; body: string[] }> = {
  shipping: {
    title: 'Shipping policy',
    body: [
      'We ship across India with insured courier partners. Every parcel is sealed and packed in tamper-evident packaging.',
      'Ready pieces are dispatched within 2 working days. Made-to-order pieces (marked on the product page) take 7–10 working days.',
      'Delivery usually takes 2–4 days in North Bengal and Sikkim, and 3–7 days for Kolkata and the rest of India.',
      'Shipping is free on orders above ₹999. Below that a flat fee is shown at checkout.',
      'You will receive tracking details on WhatsApp and SMS once the order is shipped. Please record a video while opening the parcel; we need it for any transit-damage claim.',
    ],
  },
  returns: {
    title: 'Returns & exchange',
    body: [
      'You can exchange any ready piece within 7 days of delivery if it is unused and in its original packaging with the invoice.',
      'Size issues with pola and bangles: send it back or bring it to the shop and we will exchange it for the right size free of cost.',
      'Refunds: if a piece arrives damaged or is not as described, tell us on WhatsApp within 48 hours of delivery with the unboxing video. We will replace it or refund the full amount to the original payment method within 7 working days.',
      'Made-to-order and personalised pieces cannot be returned unless they are faulty.',
      'COD advance: the confirmation advance is refunded if we cancel the order, or if you cancel before it is shipped.',
      'Lifetime buyback and exchange on silver at the prevailing rate, minus making charges, at our Alipurduar shop.',
    ],
  },
  privacy: {
    title: 'Privacy policy',
    body: [
      'We collect your name, phone, email and address only to deliver your order and to send order updates.',
      'Payments are processed by Razorpay. We never see or store your card or UPI details.',
      'We use the Meta Pixel and similar tools to measure our ads. They may set cookies and receive hashed (encrypted) contact details when you place an order. You can opt out of ad personalisation in your Facebook and Instagram settings.',
      'We do not sell your data. You can ask us to delete your data at any time on WhatsApp or by email.',
    ],
  },
  terms: {
    title: 'Terms of sale',
    body: [
      'Prices include 3% GST. Because silver prices change daily, prices may be updated without notice; the price shown when you place an order is the price you pay.',
      'Weights shown are approximate (±5%) because every piece is made by hand. Small variations in colour and pattern are part of handmade work.',
      'Orders are confirmed when payment (or the COD advance) is received, or when we confirm on call or WhatsApp.',
      'Manikanchan Manufacturing Jewellers, Newtown, Alipurduar, West Bengal. Disputes are subject to Alipurduar jurisdiction.',
    ],
  },
};

export function Policy({ slug }: { slug: string }) {
  const p = POLICIES[slug];
  return (
    <section class="sec sec--page prose">
      <header class="page-head"><h1>{p.title}</h1></header>
      {p.body.map((b) => <p>{b}</p>)}
      <p class="muted small">Last updated {new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
    </section>
  );
}
export const policyExists = (s: string) => s in POLICIES;
export const policyTitle = (s: string) => POLICIES[s]?.title;

export function NotFound({ lang }: { lang: Lang }) {
  return (
    <section class="sec sec--page notfound">
      <img src="/brand/logo-ink.svg" alt="" width="140" height="135" />
      <h1>{lang === 'bn' ? 'পাতাটি পাওয়া যায়নি' : 'We could not find that page'}</h1>
      <p><a class="btn btn--primary" href="/">{t(lang, 'continueShopping')}</a></p>
    </section>
  );
}
