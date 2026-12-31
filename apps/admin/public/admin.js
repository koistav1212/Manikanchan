/* Admin client: on-device photo resize + upload queue, copy buttons, confirm dialogs, price helper. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);

  // Confirm before destructive forms
  document.addEventListener('submit', (e) => {
    const msg = e.target.dataset.confirm;
    if (msg && !confirm(msg)) e.preventDefault();
  });

  // Copy-to-clipboard buttons
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); const t = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => (b.textContent = t), 1500); } catch { prompt('Copy this:', b.dataset.copy); }
  });

  // Suggest price: (silver rate + making) × weight × 1.03 GST, rounded up to the nearest ₹10
  const suggest = $('#suggest');
  suggest?.addEventListener('click', () => {
    const w = parseFloat($('#weight').value);
    if (!w) { $('#weight').focus(); return; }
    const price = (parseFloat(suggest.dataset.rate) + parseFloat(suggest.dataset.making)) * w * 1.03;
    $('#price').value = Math.ceil(price / 10) * 10;
  });

  // Resize on the device: big image for the store (max 1600px) + small one for AI (512px). Strips EXIF/GPS.
  async function resize(file, max, quality) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    let w, h, src;
    if (bmp) { w = bmp.width; h = bmp.height; src = bmp; }
    else {
      src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
      w = src.naturalWidth; h = src.naturalHeight;
    }
    const s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  }

  async function upload(file, productId) {
    const [big, small] = await Promise.all([resize(file, 1600, 0.85), resize(file, 512, 0.8)]);
    const fd = new FormData();
    fd.append('image', big, 'photo.jpg');
    fd.append('thumb', small, 'thumb.jpg');
    if (productId) fd.append('product_id', productId);
    const r = await fetch('/api/upload', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({ error: 'Upload failed' }));
    if (!r.ok) throw new Error(j.error || 'Upload failed');
    return { ...j, preview: URL.createObjectURL(small) };
  }

  // Scan page
  const list = $('#uploads');
  const onFiles = async (files) => {
    const same = $('#same-piece')?.checked;
    let productId = null;
    for (const file of files) {
      const card = document.createElement('div');
      card.className = 'up';
      card.innerHTML = `<div class="up__img"></div><div class="up__txt"><b>Uploading…</b><small>${file.name || 'photo'}</small></div>`;
      list.prepend(card);
      try {
        card.querySelector('b').textContent = productId ? 'Adding photo…' : 'Uploading & reading photo…';
        const res = await upload(file, productId);
        card.querySelector('.up__img').style.backgroundImage = `url(${res.preview})`;
        if (same && !productId) productId = res.productId;
        if (res.added) {
          card.querySelector('.up__txt').innerHTML = `<b>Photo added</b><small>to the same product</small>`;
        } else {
          card.querySelector('.up__txt').innerHTML = `<b>${escapeHtml(res.name)}</b><small>${res.ai ? 'AI draft' : 'Draft (AI unavailable — fill in details)'} · ${escapeHtml(res.category)}${res.tags?.length ? ' · ' + res.tags.slice(0, 4).map(escapeHtml).join(', ') : ''}</small><a class="btn btn--sm" href="/products/${res.productId}">Add price & publish →</a>`;
        }
        card.classList.add('up--ok');
      } catch (err) {
        card.classList.add('up--err');
        card.querySelector('.up__txt').innerHTML = `<b>Failed</b><small>${escapeHtml(err.message)}</small>`;
      }
    }
  };
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  ['scan-input', 'pick-input'].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener('change', () => { onFiles([...el.files]); el.value = ''; });
  });

  // Product page: add more photos
  document.querySelectorAll('[data-add-images]').forEach((el) => el.addEventListener('change', async () => {
    const label = el.closest('label').querySelector('span');
    label.textContent = 'Uploading…';
    try { for (const f of el.files) await upload(f, el.dataset.addImages); location.reload(); }
    catch (err) { label.textContent = 'Failed: ' + err.message; }
  }));
})();
