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
  delivery: {
    title: 'Delivery & ordering',
    body: [
      'This website is our catalogue. To order or ask about a piece, message us on WhatsApp or call us. We reply with availability and any details you need.',
      'We deliver within West Bengal only, by standard courier.',
      'Courier charges depend on your pincode. Tell us your pincode and we will confirm the charge before anything is sent.',
      'You pay after we confirm your order and the delivery charge with you. We will tell you how to pay on WhatsApp.',
      'Weights shown are approximate because every piece is made by hand. You are always welcome to see a piece in person at our shop in Newtown, Alipurduar.',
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
