/* Manikanchan storefront client: cart, checkout, pixel, small UI. No framework, ~8 KB. */
(() => {
  'use strict';
  const MK = window.MK || {};
  const bn = MK.lang === 'bn';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const inr = (p) => '₹' + Math.round(p / 100).toLocaleString('en-IN');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  /* ---------- Attribution: keep UTM + Meta click id from the ad that brought the visitor ---------- */
  const qs = new URLSearchParams(location.search);
  const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'];
  if (utmKeys.some((k) => qs.has(k))) {
    const u = { landing: location.pathname, ts: Date.now() };
    utmKeys.forEach((k) => qs.get(k) && (u[k] = qs.get(k).slice(0, 200)));
    if (!store.get('mk_utm_first')) store.set('mk_utm_first', u);
    store.set('mk_utm', u);
  }
  if (qs.get('fbclid') && !/(^|; )_fbc=/.test(document.cookie)) {
    document.cookie = `_fbc=fb.1.${Date.now()}.${qs.get('fbclid')}; path=/; max-age=${60 * 60 * 24 * 90}; SameSite=Lax`;
  }
  const cookie = (n) => (document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')) || [])[1] || '';

  /* ---------- Meta Pixel helper (no-op when Pixel is not configured) ---------- */
  const track = (ev, data, opts) => { if (window.fbq) { try { opts ? fbq('track', ev, data || {}, opts) : fbq('track', ev, data || {}); } catch { /* ignore */ } } };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-track]');
    if (!a) return;
    const ev = a.dataset.track;
    if (ev === 'Contact' || ev === 'FindLocation') track(ev);
  });

  /* ---------- Toast ---------- */
  const toastEl = $('.toast');
  let toastT;
  const toast = (html) => {
    if (!toastEl) return;
    toastEl.innerHTML = html;
    toastEl.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('is-on'), 3200);
  };

  /* ---------- Cart (localStorage; prices re-checked by the server) ---------- */
  const cart = {
    items: () => store.get('mk_cart', []),
    save(items) { store.set('mk_cart', items); renderCount(); },
    add(item, qty = 1) {
      const items = cart.items();
      const found = items.find((i) => i.id === item.id);
      if (found) found.qty = Math.min(10, found.qty + qty); else items.push({ ...item, qty });
      cart.save(items);
      track('AddToCart', { content_ids: [item.id], content_type: 'product', value: item.price / 100, currency: 'INR' });
    },
    setQty(id, qty) { cart.save(cart.items().map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(10, qty)) } : i))); },
    remove(id) { cart.save(cart.items().filter((i) => i.id !== id)); },
    count: () => cart.items().reduce((a, i) => a + i.qty, 0),
    subtotal: () => cart.items().reduce((a, i) => a + i.price * i.qty, 0),
  };
  const renderCount = () => {
    const n = cart.count();
    $$('.cart-count').forEach((el) => { el.textContent = n; el.classList.toggle('has', n > 0); });
  };
  renderCount();
  window.addEventListener('storage', (e) => e.key === 'mk_cart' && renderCount());

  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    const buy = e.target.closest('[data-buy]');
    if (add) {
      e.preventDefault();
      cart.add(JSON.parse(add.dataset.add));
      toast(`${bn ? 'ব্যাগে রাখা হয়েছে' : 'Added to cart'} <a href="/cart">${bn ? 'ব্যাগ দেখুন' : 'View cart'} →</a>`);
    } else if (buy) {
      e.preventDefault();
      const item = JSON.parse(buy.dataset.buy);
      if (!cart.items().some((i) => i.id === item.id)) cart.add(item);
      location.href = '/checkout';
    }
  });

  /* ---------- Mobile drawer ---------- */
  const drawer = $('#drawer');
  const menuBtn = $('.hdr__menu');
  const setDrawer = (open) => {
    if (!drawer) return;
    drawer.hidden = !open;
    menuBtn?.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('no-scroll', open);
    document.documentElement.style.overflow = open ? 'hidden' : '';
    if (open) $('.drawer__close', drawer)?.focus(); else menuBtn?.focus();
  };
  menuBtn?.addEventListener('click', () => setDrawer(true));
  drawer?.addEventListener('click', (e) => { if (e.target === drawer || e.target.closest('.drawer__close')) setDrawer(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer && !drawer.hidden) setDrawer(false); });

  /* ---------- Product page: gallery thumbs, sticky buy bar, ViewContent ---------- */
  if (window.MK_VIEW) track('ViewContent', { content_ids: [MK_VIEW.id], content_type: 'product', value: MK_VIEW.value, currency: 'INR' });
  const trackEl = $('.pdp__track');
  if (trackEl) {
    const thumbs = $$('.pdp__thumbs button');
    thumbs.forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.thumb;
      trackEl.scrollTo({ left: trackEl.clientWidth * i, behavior: 'smooth' });
    }));
    trackEl.addEventListener('scroll', () => {
      const i = Math.round(trackEl.scrollLeft / trackEl.clientWidth);
      thumbs.forEach((b, j) => b.classList.toggle('is-on', i === j));
    }, { passive: true });
  }
  const buybar = $('.buybar');
  const actions = $('.pdp__actions');
  if (buybar && actions && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => {
      const show = !en.isIntersecting && en.boundingClientRect.top < 0;
      buybar.classList.toggle('is-on', show);
      document.body.classList.toggle('has-buybar', show);
    }).observe(actions);
  }

  /* ---------- Shipping maths shared by cart + checkout ---------- */
  const ship = window.MK_SHIP || { fee: 7900, free: 99900, adv: 19900, online: false };
  const shippingFor = (sub) => (sub >= ship.free ? 0 : ship.fee);

  /* ---------- Cart page ---------- */
  const cartEl = $('#cart');
  async function refreshPrices() {
    const items = cart.items();
    if (!items.length) return;
    try {
      const r = await fetch('/api/products?ids=' + items.map((i) => encodeURIComponent(i.id)).join(','));
      const fresh = await r.json();
      const map = new Map(fresh.map((p) => [p.id, p]));
      const next = items.filter((i) => map.has(i.id)).map((i) => ({ ...i, price: map.get(i.id).price, name: map.get(i.id).name, image: map.get(i.id).image, stock: map.get(i.id).stock }));
      if (JSON.stringify(next) !== JSON.stringify(items)) cart.save(next);
    } catch { /* offline: keep local prices, server re-checks anyway */ }
  }
  function renderCart() {
    if (!cartEl) return;
    const items = cart.items();
    const list = $('#cart-items');
    const sum = $('#cart-summary');
    if (!items.length) {
      list.innerHTML = `<p class="empty">${esc(cartEl.dataset.empty)}</p><a class="btn btn--primary" href="/collections/pola">${esc(cartEl.dataset.continue)}</a>`;
      sum.hidden = true;
      return;
    }
    list.innerHTML = items.map((i) => `
      <div class="line" data-id="${esc(i.id)}">
        <a href="/p/${esc(i.slug)}"><img src="${esc(i.image)}" alt="" width="88" height="88"></a>
        <div>
          <h3><a href="/p/${esc(i.slug)}">${esc(i.name)}</a></h3>
          <div class="qty"><button type="button" data-q="-1" aria-label="Decrease">−</button><span>${i.qty}</span><button type="button" data-q="1" aria-label="Increase">+</button></div>
          <div><button type="button" class="line__rm">${bn ? 'সরান' : 'Remove'}</button></div>
        </div>
        <div class="line__price">${inr(i.price * i.qty)}</div>
      </div>`).join('');
    const sub = cart.subtotal(), sh = shippingFor(sub);
    $('#sum-sub').textContent = inr(sub);
    $('#sum-ship').textContent = sh ? inr(sh) : (bn ? 'ফ্রি' : 'Free');
    $('#sum-total').textContent = inr(sub + sh);
    const text = [bn ? 'নমস্কার, আমি অর্ডার করতে চাই:' : 'Hello Manikanchan, I would like to order:', ...items.map((i) => `• ${i.name} × ${i.qty} — ${inr(i.price * i.qty)}`), `${bn ? 'মোট' : 'Total'}: ${inr(sub + sh)}`].join('\n');
    $('#cart-wa').href = `https://wa.me/${MK.wa}?text=${encodeURIComponent(text)}`;
    sum.hidden = false;
  }
  if (cartEl) {
    renderCart();
    refreshPrices().then(renderCart);
    cartEl.addEventListener('click', (e) => {
      const line = e.target.closest('.line');
      if (!line) return;
      const id = line.dataset.id;
      const q = e.target.closest('[data-q]');
      if (q) { const it = cart.items().find((i) => i.id === id); cart.setQty(id, it.qty + Number(q.dataset.q)); renderCart(); }
      if (e.target.closest('.line__rm')) { cart.remove(id); renderCart(); }
    });
  }

  /* ---------- Checkout ---------- */
  const form = $('#checkout-form');
  if (form) {
    const saved = store.get('mk_addr', {});
    Object.entries(saved).forEach(([k, v]) => { if (form.elements[k] && typeof v === 'string') form.elements[k].value = v; });
    const errEl = $('#checkout-error');
    const btn = $('#place-order');
    const method = () => (form.querySelector('input[name=method]:checked') || {}).value || 'whatsapp';
    const renderSummary = () => {
      const items = cart.items();
      if (!items.length) { location.replace('/cart'); return; }
      $('#co-items').innerHTML = items.map((i) => `<li><img src="${esc(i.image)}" alt="" width="56" height="56"><span>${esc(i.name)} × ${i.qty}</span><b>${inr(i.price * i.qty)}</b></li>`).join('');
      const sub = cart.subtotal(), sh = shippingFor(sub), total = sub + sh;
      $('#co-sub').textContent = inr(sub);
      $('#co-ship').textContent = sh ? inr(sh) : (bn ? 'ফ্রি' : 'Free');
      $('#co-total').textContent = inr(total);
      const m = method();
      const now = m === 'prepaid' ? total : m === 'cod' && ship.online ? Math.min(ship.adv, total) : 0;
      $('.co-now').hidden = !(m === 'cod' && now > 0);
      $('#co-now').textContent = inr(now);
      btn.textContent = m === 'prepaid' ? `${bn ? 'পেমেন্ট করুন' : 'Pay'} ${inr(total)}` : m === 'cod' && now ? `${bn ? 'নিশ্চিত করতে দিন' : 'Pay'} ${inr(now)} ${bn ? '' : 'to confirm'}` : m === 'whatsapp' ? (bn ? 'হোয়াটসঅ্যাপে অর্ডার পাঠান' : 'Send order on WhatsApp') : (bn ? 'অর্ডার করুন' : 'Place order');
    };
    refreshPrices().then(renderSummary);
    renderSummary();
    track('InitiateCheckout', { value: cart.subtotal() / 100, currency: 'INR', num_items: cart.count(), content_ids: cart.items().map((i) => i.id), content_type: 'product' });
    form.addEventListener('change', (e) => { if (e.target.name === 'method') renderSummary(); e.target.closest('.field')?.classList.remove('is-bad'); });

    const showErr = (msg, fields) => {
      errEl.textContent = msg; errEl.hidden = false;
      (fields || []).forEach((f) => form.elements[f]?.closest('.field')?.classList.add('is-bad'));
      const first = (fields || []).map((f) => form.elements[f]).find(Boolean);
      (first || errEl).focus?.();
      errEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      $$('.field.is-bad', form).forEach((f) => f.classList.remove('is-bad'));
      const fd = Object.fromEntries(new FormData(form));
      fd.phone = String(fd.phone || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
      const bad = [];
      if (String(fd.name || '').trim().length < 2) bad.push('name');
      if (!/^[6-9]\d{9}$/.test(fd.phone)) bad.push('phone');
      if (String(fd.address1 || '').trim().length < 5) bad.push('address1');
      if (!String(fd.city || '').trim()) bad.push('city');
      if (!/^[1-9]\d{5}$/.test(String(fd.pincode || ''))) bad.push('pincode');
      if (bad.length) return showErr(bn ? 'লাল চিহ্নিত ঘরগুলো ঠিক করুন।' : 'Please fix the highlighted fields.', bad);
      const { name, phone, email, address1, address2, city, state, pincode } = fd;
      store.set('mk_addr', { name, phone, email, address1, address2, city, state, pincode });

      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = bn ? 'অপেক্ষা করুন…' : 'Please wait…';
      // Open a blank tab synchronously for WhatsApp so pop-up blockers allow it.
      const waWin = method() === 'whatsapp' ? window.open('', '_blank') : null;
      try {
        const r = await fetch('/api/orders', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...fd, method: method(), items: cart.items().map((i) => ({ id: i.id, qty: i.qty })), utm: store.get('mk_utm', store.get('mk_utm_first', {})), fbp: cookie('_fbp'), fbc: cookie('_fbc') }),
        });
        const res = await r.json();
        if (!r.ok) { waWin?.close(); throw Object.assign(new Error(res.error || 'Error'), { fields: res.fields }); }
        if (res.razorpay) {
          if (!window.Razorpay) throw new Error(bn ? 'পেমেন্ট লোড হয়নি। পেজটি রিফ্রেশ করুন।' : 'Payment window did not load. Please refresh and try again.');
          const rz = new Razorpay({
            ...res.razorpay,
            handler: async (p) => {
              btn.textContent = bn ? 'পেমেন্ট যাচাই হচ্ছে…' : 'Verifying payment…';
              const v = await fetch(`/api/orders/${res.orderId}/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) });
              const vr = await v.json();
              if (v.ok) { cart.save([]); location.href = vr.orderUrl; } else { showErr(vr.error); btn.disabled = false; btn.textContent = label; }
            },
            modal: { ondismiss: () => { btn.disabled = false; btn.textContent = label; showErr(bn ? 'পেমেন্ট সম্পূর্ণ হয়নি। আবার চেষ্টা করুন বা হোয়াটসঅ্যাপে অর্ডার দিন।' : 'Payment was not completed. Try again, or choose WhatsApp / COD.'); } },
          });
          rz.on('payment.failed', (f) => showErr((f && f.error && f.error.description) || 'Payment failed'));
          rz.open();
          return;
        }
        cart.save([]);
        if (res.waUrl && waWin) waWin.location.href = res.waUrl;
        else if (res.waUrl) window.open(res.waUrl, '_blank');
        location.href = res.orderUrl;
      } catch (err) {
        btn.disabled = false; btn.textContent = label;
        showErr(err.message || 'Something went wrong', err.fields);
      }
    });
  }

  /* ---------- Order page: Purchase (or Lead) once, deduped with the server event ---------- */
  if (window.MK_ORDER) {
    const o = MK_ORDER;
    const key = 'mk_tracked_' + o.id;
    if (!store.get(key) && window.fbq) {
      if (o.confirmed) track('Purchase', { value: o.value, currency: 'INR', content_ids: o.ids, content_type: 'product', num_items: o.n }, { eventID: 'order_' + o.id });
      else track('Lead', { value: o.value, currency: 'INR' }, { eventID: 'lead_' + o.id });
      store.set(key, 1);
    }
  }
})();
