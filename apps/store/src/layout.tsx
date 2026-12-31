import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';
import { Env, NavCat, Product, imgUrl, isNew, waLink } from './lib';
import { Lang, t } from './i18n';

export const Icon = {
  bag: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.5h14l-1 12.2a1.5 1.5 0 0 1-1.5 1.3h-9a1.5 1.5 0 0 1-1.5-1.3zM8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" /></svg>,
  menu: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" /></svg>,
  close: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>,
  arrow: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  down: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>,
  pin: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>,
  phone: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3.5l1.5 4-2 1.3a11 11 0 0 0 5.7 5.7L15 13l4 1.5V18a2 2 0 0 1-2 2A14 14 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>,
  shield: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5.5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z" /><path d="m9 12 2 2 4-4" /></svg>,
  truck: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></svg>,
  hand: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5V4.5a1.5 1.5 0 0 1 3 0v6m0-4a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 14.5a1.6 1.6 0 0 1 2.6-1.9L8 15" /></svg>,
  cash: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6.5 9.5v.01M17.5 14.5v.01" /></svg>,
  whatsapp: <svg viewBox="0 0 24 24" aria-hidden="true" class="fill"><path d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.8l5.1-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-3-.2-.3A8 8 0 1 1 12 19.9zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.9 2c0 1.2.9 2.4 1 2.5.1.2 1.8 2.7 4.3 3.8 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.7-.4z" /></svg>,
  instagram: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.3 6.7v.01" /></svg>,
  facebook: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8.5h2.5V5H14a3.5 3.5 0 0 0-3.5 3.5V11H8v3.5h2.5V21H14v-6.5h2.5L17 11h-3V9a.5.5 0 0 1 .5-.5z" /></svg>,
};

type LayoutProps = {
  env: Env; lang: Lang; title: string; description?: string; path: string; image?: string;
  page?: string; children: Child; jsonLd?: object | object[]; noindex?: boolean; scripts?: string[]; nav?: NavCat[];
};

export function Layout(p: LayoutProps) {
  const { env, lang } = p;
  const url = env.SITE_URL.replace(/\/$/, '') + p.path;
  const ogImage = p.image ? (p.image.startsWith('http') ? p.image : env.SITE_URL.replace(/\/$/, '') + p.image) : env.SITE_URL.replace(/\/$/, '') + '/brand/og.jpg';
  const fonts = lang === 'bn'
    ? 'https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,500;0,600;1,500&family=Montserrat:wght@400;500;600&family=Noto+Serif+Bengali:wght@500;600&family=Hind+Siliguri:wght@400;500;600&display=swap'
    : 'https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,500;0,600;1,500&family=Montserrat:wght@400;500;600&display=swap';
  const cfg = { wa: env.WHATSAPP_NUMBER, pixel: env.META_PIXEL_ID || '', lang, rzp: env.RAZORPAY_KEY_ID || '' };
  return (
    <>
      {raw('<!doctype html>')}
      <html lang={lang === 'bn' ? 'bn' : 'en-IN'}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
          <title>{p.title}</title>
          <meta name="description" content={p.description || 'Handcrafted silver-work pola, puja silver and idols from Manikanchan Manufacturing Jewellers, Alipurduar. Maker’s price, COD and insured delivery across India.'} />
          <link rel="canonical" href={url} />
          {p.noindex && <meta name="robots" content="noindex" />}
          <meta name="theme-color" content="#1e1d1b" />
          <link rel="icon" href="/brand/favicon.svg" type="image/svg+xml" />
          <meta property="og:type" content={p.page === 'product' ? 'product' : 'website'} />
          <meta property="og:site_name" content="Manikanchan" />
          <meta property="og:title" content={p.title} />
          <meta property="og:description" content={p.description || 'Handcrafted silver from Alipurduar'} />
          <meta property="og:url" content={url} />
          <meta property="og:image" content={ogImage} />
          <meta name="twitter:card" content="summary_large_image" />
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
          <link rel="stylesheet" href={fonts} />
          <link rel="stylesheet" href="/assets/site.css?v=2" />
          {p.jsonLd && raw(`<script type="application/ld+json">${JSON.stringify(p.jsonLd).replace(/</g, '\\u003c')}</script>`)}
          {raw(`<script>window.MK=${JSON.stringify(cfg)}</script>`)}
          {env.META_PIXEL_ID && raw(`<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${env.META_PIXEL_ID.replace(/\D/g, '')}');fbq('track','PageView');</script>`)}
        </head>
        <body class={`pg-${p.page || 'page'} lang-${lang}`}>
          <a class="skip" href="#main">Skip to content</a>
          <Header env={env} lang={lang} page={p.page} nav={p.nav || []} />
          <main id="main">{p.children}</main>
          <Footer env={env} lang={lang} nav={p.nav || []} />
          <a class="wa-fab" href={waLink(env, lang === 'bn' ? 'নমস্কার, আমি মণিকাঞ্চনের গয়না নিয়ে জানতে চাই।' : 'Hello Manikanchan, I would like to know more about your jewellery.')} target="_blank" rel="noopener" data-track="Contact" aria-label={t(lang, 'chatWhatsApp')}>{Icon.whatsapp}<span>{t(lang, 'chatWhatsApp')}</span></a>
          <div class="toast" role="status" aria-live="polite"></div>
          <script src="/assets/app.js?v=2" defer></script>
          {(p.scripts || []).map((s) => <script src={s} defer></script>)}
        </body>
      </html>
    </>
  );
}

function Header({ env, lang, page, nav }: { env: Env; lang: Lang; page?: string; nav: NavCat[] }) {
  const bn = lang === 'bn';
  return (
    <>
    <header class={`hdr ${page === 'home' ? 'hdr--home' : ''}`}>
      <div class="hdr__in">
        <button class="hdr__menu icon-btn" type="button" aria-label={t(lang, 'menu')} aria-expanded="false" aria-controls="drawer">{Icon.menu}</button>
        <a href="/" class="hdr__logo" aria-label="Manikanchan home">
          <img class="logo-ink" src="/brand/wordmark-ink.svg" alt="Manikanchan Manufacturing Jewellers" width="200" height="53" />
          <img class="logo-gold" src="/brand/wordmark-gold.svg" alt="" width="200" height="53" aria-hidden="true" />
        </a>
        <div class="hdr__right">
          <a class="hdr__lang" href={`/lang/${lang === 'bn' ? 'en' : 'bn'}`} hreflang={lang === 'bn' ? 'en' : 'bn'} rel="nofollow">{t(lang, 'language')}</a>
          <a class="hdr__cart icon-btn" href={waLink(env, 'Hello Manikanchan!')} target="_blank" rel="noopener" data-track="Contact" aria-label={t(lang, 'chatWhatsApp')}>{Icon.whatsapp}</a>
        </div>
      </div>
      <nav class="mnav" aria-label={bn ? 'বিভাগ' : 'Categories'}>
        <ul class="mnav__list" style={`--items:${nav.length + 2}`}>
          <li class="mnav__item"><a class="mnav__link" href="/collections/new">{t(lang, 'newIn')}</a></li>
          {nav.map((ct) => (
            <li class="mnav__item has-mega">
              <a class="mnav__link" href={`/collections/${ct.slug}`} aria-haspopup="true">{bn ? ct.bn : ct.en}</a>
              <div class="mega">
                <div class="mega__in">
                  <div class="mega__col mega__col--styles">
                    <p class="mega__h">{bn ? 'ধরন অনুযায়ী' : 'Shop styles'}</p>
                    <ul class={`mega__links ${ct.styles.length > 5 ? 'mega__links--2' : ''}`}>{ct.styles.map((l) => <li><a href={l.href}>{bn ? l.bn : l.en}</a></li>)}</ul>
                  </div>
                  <div class="mega__col">
                    <p class="mega__h">{bn ? 'বাছাই' : 'Curations'}</p>
                    <ul class="mega__links">{ct.curations.map((l) => <li><a href={l.href}>{bn ? l.bn : l.en}</a></li>)}</ul>
                  </div>
                  <div class="mega__tiles">
                    {ct.tiles.map((tl) => (
                      <a class="mega__tile" href={tl.href}>
                        <span class="mega__img"><img src={tl.img} alt="" loading="lazy" decoding="async" width="400" height="400" /></span>
                        <span class="mega__cap">{bn ? tl.caption_bn : tl.caption}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </li>
          ))}
          <li class="mnav__item"><a class="mnav__link" href="/visit">{t(lang, 'visit')}</a></li>
        </ul>
      </nav>
    </header>
      <div class="drawer" id="drawer" hidden>
        <div class="drawer__panel" role="dialog" aria-modal="true" aria-label={t(lang, 'menu')}>
          <button class="icon-btn drawer__close" type="button" aria-label={t(lang, 'close')}>{Icon.close}</button>
          <img src="/brand/logo-ink.svg" alt="" width="120" height="116" class="drawer__mark" />
          <nav aria-label="Mobile">
            <a href="/collections/new">{t(lang, 'newIn')}</a>
            {nav.map((ct) => (
              <details class="dnav">
                <summary>{bn ? ct.bn : ct.en}</summary>
                <div class="dnav__body">
                  <p class="dnav__h">{bn ? 'ধরন' : 'Styles'}</p>
                  <div class="dnav__chips">{ct.styles.map((l) => <a href={l.href}>{bn ? l.bn : l.en}</a>)}</div>
                  <p class="dnav__h">{bn ? 'বাছাই' : 'Curations'}</p>
                  <div class="dnav__chips">{ct.curations.slice(1).map((l) => <a href={l.href}>{bn ? l.bn : l.en}</a>)}</div>
                </div>
              </details>
            ))}
            <a href="/visit">{t(lang, 'visit')}</a>
          </nav>
          <a class="btn btn--wa" href={waLink(env, 'Hello Manikanchan!')} target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp} {t(lang, 'chatWhatsApp')}</a>
        </div>
      </div>
    </>
  );
}

function Footer({ env, lang, nav }: { env: Env; lang: Lang; nav: NavCat[] }) {
  const phone = env.WHATSAPP_NUMBER.replace(/^91/, '');
  return (
    <footer class="ftr">
      <div class="ftr__in">
        <div class="ftr__brand">
          <img src="/brand/logo-gold.svg" alt="Manikanchan Manufacturing Jewellers" width="170" height="164" loading="lazy" />
          <p>{lang === 'bn' ? 'হাতে তৈরি রুপোর পলা, পুজোর রুপো ও মূর্তি। নিউটাউন, আলিপুরদুয়ার।' : 'Handcrafted silver-work pola, puja silver and idols. Newtown, Alipurduar.'}</p>
          <div class="ftr__social">
            <a href={waLink(env, 'Hello Manikanchan!')} aria-label="WhatsApp" target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp}</a>
            {env.INSTAGRAM_URL && <a href={env.INSTAGRAM_URL} aria-label="Instagram" target="_blank" rel="noopener">{Icon.instagram}</a>}
            {env.FACEBOOK_URL && <a href={env.FACEBOOK_URL} aria-label="Facebook" target="_blank" rel="noopener">{Icon.facebook}</a>}
          </div>
        </div>
        <div>
          <h3>{t(lang, 'shop')}</h3>
          <ul>
            <li><a href="/collections/new">{t(lang, 'newIn')}</a></li>
            {nav.map((ct) => <li><a href={`/collections/${ct.slug}`}>{lang === 'bn' ? ct.bn : ct.en}</a></li>)}
          </ul>
        </div>
        <div>
          <h3>{lang === 'bn' ? 'সাহায্য' : 'Help'}</h3>
          <ul>
            <li><a href="/policies/delivery">{lang === 'bn' ? 'ডেলিভারি ও অর্ডার' : 'Delivery & ordering'}</a></li>
            <li><a href={waLink(env, 'Hello Manikanchan!')} target="_blank" rel="noopener" data-track="Contact">{t(lang, 'chatWhatsApp')}</a></li>
          </ul>
        </div>
        <div>
          <h3>{t(lang, 'visit')}</h3>
          <address>Manikanchan Manufacturing Jewellers<br />{env.STORE_ADDRESS}</address>
          <p><a href={`tel:+91${phone}`}>+91 {phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</a></p>
          <p><a href={env.STORE_MAPS_URL} target="_blank" rel="noopener">{t(lang, 'directions')} →</a></p>
        </div>
      </div>
      <p class="ftr__base">© {new Date().getFullYear()} Manikanchan Manufacturing Jewellers · Alipurduar, West Bengal</p>
    </footer>
  );
}

export function ProductCard({ p, lang, eager }: { p: Product; lang: Lang; eager?: boolean }) {
  const name = lang === 'bn' && p.name_bn ? p.name_bn : p.name;
  return (
    <article class="card">
      <a href={`/p/${p.slug}`} class="card__link">
        <div class="card__img">
          <img src={imgUrl(p.image)} alt={name} loading={eager ? 'eager' : 'lazy'} decoding="async" width="600" height="600" />
          {isNew(p) && <span class="badge">{t(lang, 'new')}</span>}
        </div>
        <h3 class="card__name">{name}</h3>
        <p class="card__meta">{[p.weight_g ? `${p.weight_g} g` : '', p.purity || ''].filter(Boolean).join(' · ')}</p>
      </a>
    </article>
  );
}

export function Trust({ lang }: { lang: Lang }) {
  return (
    <ul class="trust">
      <li>{Icon.shield}<span>{t(lang, 'trust1')}</span></li>
      <li>{Icon.hand}<span>{t(lang, 'trust2')}</span></li>
      <li>{Icon.cash}<span>{t(lang, 'trust3')}</span></li>
      <li>{Icon.truck}<span>{t(lang, 'trust4')}</span></li>
    </ul>
  );
}
