import { Env, NavCat, Product, waLink } from '../lib';
import { Lang, t } from '../i18n';
import { Icon, ProductCard, Trust } from '../layout';

export function Home({ env, lang, newest, cats }: { env: Env; lang: Lang; newest: Product[]; cats: NavCat[] }) {
  const bn = lang === 'bn';
  const wa = waLink(env, bn ? 'নমস্কার, আমি রুপোর পলা দেখতে চাই।' : 'Hello Manikanchan, I would like to see your silver-work pola.');
  return (
    <>
      {/* Scroll story: a pinned stage with four steps and a 3D pola that moves between them */}
      <section class="story" id="story" aria-label="Manikanchan">
        <div class="story__stage">
          <div class="story__bg" aria-hidden="true"></div>
          <canvas class="story__gl" id="pola-gl" aria-hidden="true"></canvas>
          <img class="story__fallback" src="/img/seed/pola-12.jpg" alt={bn ? 'রুপোর কাজ করা লাল পলা' : 'Red pola with hand-set silver work'} width="900" height="1200" />

          <div class="step step--0 is-active" data-step="0">
            <p class="eyebrow">{bn ? 'ম্যানুফ্যাকচারিং জুয়েলার্স · আলিপুরদুয়ার' : 'Manufacturing Jewellers · Alipurduar'}</p>
            <h1 class="split" aria-label="Manikanchan">
              <span class="split__l">Mani</span><span class="split__r">kanchan</span>
            </h1>
            <p class="step__lead">{bn ? 'নিজেদের কারখানায় তৈরি রুপোর কাজের পলা।' : 'Silver-work pola, made in our own workshop.'}</p>
            <div class="step__cta">
              <a class="btn btn--primary" href="/collections/bangles" data-track="ShopClick">{bn ? 'পলা দেখুন' : 'Shop pola'} {Icon.arrow}</a>
              <a class="btn btn--ghost" href={wa} target="_blank" rel="noopener" data-track="Contact">{Icon.whatsapp} {bn ? 'হোয়াটসঅ্যাপে অর্ডার' : 'Order on WhatsApp'}</a>
            </div>
          </div>

          <div class="step step--1" data-step="1" aria-hidden="true">
            <p class="eyebrow">01 — {bn ? 'আমাদের কাজ' : 'What we make'}</p>
            <h2 class="step__title">{bn ? <>আলিপুরদুয়ারে<br />হাতে তৈরি</> : <>Made by hand<br />in Alipurduar</>}</h2>
            <div class="acc" role="list">
              {cats.slice(0, 5).map((c, i) => (
                <div class={`acc__item ${i === 0 ? 'is-open' : ''}`} role="listitem">
                  <button class="acc__head" type="button" aria-expanded={i === 0 ? 'true' : 'false'}>
                    <span>{bn ? c.bn : c.en}</span><i aria-hidden="true"></i>
                  </button>
                  <div class="acc__body"><div>
                    <p>{bn ? c.blurb_bn : c.blurb}</p>
                    <a href={`/collections/${c.slug}`}>{bn ? 'দেখুন' : 'Shop'} {Icon.arrow}</a>
                  </div></div>
                </div>
              ))}
            </div>
          </div>

          <div class="step step--2" data-step="2" aria-hidden="true">
            <p class="eyebrow">02 — {bn ? 'আমাদের কারখানা' : 'Our workshop'}</p>
            <h2 class="step__title">{bn ? <>মাঝে কেউ নেই।<br />শুধু রুপো আর কাজ।</> : <>No middlemen.<br />Just silver and skill.</>}</h2>
            <ul class="facts">
              <li><b>925</b><span>{bn ? 'পরীক্ষিত স্টার্লিং রুপো' : 'Tested sterling silver'}</span></li>
              <li><b>g</b><span>{bn ? 'প্রতিটি পণ্যে ওজন লেখা' : 'Weight shown on every piece'}</span></li>
              <li><b>WB</b><span>{bn ? 'পশ্চিমবঙ্গে ডেলিভারি' : 'Delivery across West Bengal'}</span></li>
            </ul>
            <a class="btn btn--primary" href="/collections/new">{t(lang, 'newIn')} {Icon.arrow}</a>
          </div>

          <div class="step step--3" data-step="3" aria-hidden="true">
            <p class="eyebrow">03 — {bn ? 'আপনার দিন' : 'Your occasion'}</p>
            <h2 class="step__title">{bn ? 'রোজের, না উৎসবের?' : 'Everyday, or festive?'}</h2>
            <div class="pill" role="group" aria-label={bn ? 'উপলক্ষ' : 'Occasion'}>
              <button type="button" class="pill__opt is-on" data-mode="day" aria-pressed="true">{bn ? 'রোজের' : 'Everyday'}</button>
              <button type="button" class="pill__opt" data-mode="night" aria-pressed="false">{bn ? 'উৎসবের' : 'Festive'}</button>
              <span class="pill__thumb" aria-hidden="true"></span>
            </div>
            <p class="step__lead mode-day">{bn ? 'অফিস, কলেজ আর রোজের জন্য হালকা পলা।' : 'Light pola for office, college and every day.'}</p>
            <p class="step__lead mode-night">{bn ? 'বিয়ে, দুর্গাপুজো আর পয়লা বৈশাখের জন্য চওড়া, জোড়া সারির পলা।' : 'Broad, double-row pola for weddings, Durga Puja and Poila Baishakh.'}</p>
            <a class="btn btn--primary" href="/collections/bangles">{bn ? 'পলা দেখুন' : 'Shop pola'} {Icon.arrow}</a>
          </div>

          <div class="story__ui">
            <ol class="dots" aria-label={bn ? 'অংশ' : 'Sections'}>
              {[0, 1, 2, 3].map((i) => <li><button type="button" data-go={i} aria-label={`${i + 1} / 4`} class={i === 0 ? 'is-on' : ''}></button></li>)}
            </ol>
            <button type="button" class="spin" id="spin-hint" aria-label={bn ? 'নিজে ঘুরিয়ে দেখুন' : 'Turn it yourself'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" /></svg>
              <span>{bn ? 'নিজে ঘোরান' : 'Turn it yourself'}</span>
            </button>
            <button type="button" class="next" id="story-next" aria-label={bn ? 'পরের অংশ' : 'Next section'}>
              <span>{bn ? 'পরের' : 'Next'}</span>{Icon.down}
            </button>
          </div>
        </div>
      </section>


      {cats.length > 0 && (
        <section class="sbc" aria-labelledby="sbc-h">
          <div class="sbc__wrap">
            <p class="sbc__script">{bn ? 'চিরন্তন ঐতিহ্য' : 'Timeless Traditions'}</p>
            <h2 id="sbc-h" class="sbc__h">{t(lang, 'shopByCategory')}</h2>
            <ul class="sbc__list" data-sbc-list>
              {cats.map((c) => (
                <li>
                  <a class="sbc__card" href={`/collections/${c.slug}`}>
                    <span class="sbc__media"><img src={c.cover} alt={bn ? c.bn : c.en} loading="lazy" decoding="async" width="500" height="500" /></span>
                    <span class="sbc__label">{bn ? c.bn : c.en}<span class="sbc__arrow" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6h9M7 2.5L10.5 6 7 9.5" /></svg></span></span>
                  </a>
                </li>
              ))}
            </ul>
            <div class="sbc__nav" data-sbc-nav hidden>
              <button type="button" class="sbc__btn" data-sbc-prev aria-label={bn ? 'আগের বিভাগ' : 'Previous categories'}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 1.5L3 6l4.5 4.5" /></svg></button>
              <button type="button" class="sbc__btn" data-sbc-next aria-label={bn ? 'পরের বিভাগ' : 'Next categories'}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 1.5L9 6l-4.5 4.5" /></svg></button>
            </div>
            <div class="sbc__dots" data-sbc-dots aria-hidden="true"></div>
          </div>
        </section>
      )}

      <section class="sec">
        <div class="sec__head">
          <h2>{t(lang, 'newIn')}</h2>
          <a class="link-arrow" href="/collections/new">{t(lang, 'viewAll')} {Icon.arrow}</a>
        </div>
        <div class="grid">
          {newest.map((p) => <ProductCard p={p} lang={lang} />)}
        </div>
      </section>

      <section class="sec sec--tight"><Trust lang={lang} /></section>

      <section class="visit-band">
        <img src="/img/seed/shop-front.jpg" alt={bn ? 'নিউটাউন, আলিপুরদুয়ারে মণিকাঞ্চনের দোকান' : 'Manikanchan shopfront in Newtown, Alipurduar'} loading="lazy" width="864" height="1152" />
        <div class="visit-band__text">
          <p class="eyebrow">{t(lang, 'visit')}</p>
          <h2>{t(lang, 'visitTitle')}</h2>
          <p>{t(lang, 'visitBody')}</p>
          <div class="step__cta">
            <a class="btn btn--primary" href={env.STORE_MAPS_URL} target="_blank" rel="noopener" data-track="FindLocation">{Icon.pin} {t(lang, 'directions')}</a>
            <a class="btn btn--ghost" href={`tel:+${env.WHATSAPP_NUMBER}`} data-track="Contact">{Icon.phone} {t(lang, 'callUs')}</a>
          </div>
        </div>
      </section>
    </>
  );
}
