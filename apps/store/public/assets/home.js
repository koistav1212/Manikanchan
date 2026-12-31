/* Home scroll story + ray-marched WebGL2 pola bangle.
 * - The stage is pinned (CSS sticky). Scroll position picks the step; every change plays a
 *   time-based transition (text fades out, bangle travels and turns for LEN seconds, text fades in).
 * - The bangle is drawn with signed distance functions: red lacquer body, silver beads, granules and wires.
 * - When it stops moving, extra jittered samples are blended in (progressive anti-aliasing), then rendering stops.
 * - Falls back to a photo when WebGL2 is missing, motion is reduced, or the device is low-end. */
(() => {
  'use strict';
  const story = document.getElementById('story');
  if (!story) return;
  const body = document.body;
  const steps = [...story.querySelectorAll('.step')];
  const dots = [...story.querySelectorAll('.dots button')];
  const nextBtn = document.getElementById('story-next');
  const spinBtn = document.getElementById('spin-hint');
  const hdr = document.querySelector('.hdr');
  const N = steps.length;
  const LEN = 1.5;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let step = -1;

  /* ---------- Step selection from scroll ---------- */
  const span = () => story.offsetHeight - innerHeight;                 // pinned scroll distance
  const progress = () => Math.min(1, Math.max(0, -story.getBoundingClientRect().top / Math.max(1, span())));
  const stepAt = (p) => Math.min(N - 1, Math.floor(p * N));
  const scrollToStep = (i) => {
    const top = story.getBoundingClientRect().top + scrollY;
    const y = i >= N ? top + story.offsetHeight - innerHeight + 2 + innerHeight * 0.6 : top + span() * ((i + 0.5) / N);
    scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  };

  function setStep(i) {
    if (i === step) return;
    step = i;
    steps.forEach((s, j) => { s.classList.toggle('is-active', j === i); s.setAttribute('aria-hidden', j === i ? 'false' : 'true'); s.inert = j !== i; });
    dots.forEach((d, j) => { d.classList.toggle('is-on', j === i); d.setAttribute('aria-current', j === i ? 'step' : 'false'); });
    nextBtn.classList.toggle('is-last', i === N - 1);
    gl && gl.goTo(i);
  }
  function onScroll() {
    const p = progress();
    setStep(stepAt(p));
    const r = story.getBoundingClientRect();
    hdr && hdr.classList.toggle('is-solid', r.bottom <= innerHeight + 1);
    body.classList.toggle('past-story', r.bottom <= innerHeight * 0.6);
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  nextBtn.addEventListener('click', () => scrollToStep(step + 1));
  dots.forEach((d) => d.addEventListener('click', () => scrollToStep(+d.dataset.go)));
  addEventListener('keydown', (e) => {
    if (step < 0 || story.getBoundingClientRect().bottom < innerHeight * 0.5 || e.target.closest?.('input,textarea,select')) return;
    if (e.key === 'PageDown' && step < N - 1) { e.preventDefault(); scrollToStep(step + 1); }
    if (e.key === 'PageUp' && step > 0 && progress() < 1) { e.preventDefault(); scrollToStep(step - 1); }
  });

  /* ---------- Accordion (step 1) ---------- */
  story.querySelectorAll('.acc__head').forEach((h) => h.addEventListener('click', () => {
    const item = h.parentElement;
    const open = !item.classList.contains('is-open');
    item.parentElement.querySelectorAll('.acc__item').forEach((it) => { it.classList.remove('is-open'); it.querySelector('.acc__head').setAttribute('aria-expanded', 'false'); });
    if (open) { item.classList.add('is-open'); h.setAttribute('aria-expanded', 'true'); }
  }));

  /* ---------- Everyday / Festive (step 3) ---------- */
  story.querySelectorAll('.pill__opt').forEach((b) => b.addEventListener('click', () => {
    const night = b.dataset.mode === 'night';
    body.classList.toggle('festive', night);
    story.querySelectorAll('.pill__opt').forEach((o) => { const on = o === b; o.classList.toggle('is-on', on); o.setAttribute('aria-pressed', String(on)); });
    gl && gl.setNight(night ? 1 : 0);
  }));

  /* ---------- WebGL ---------- */
  const canvas = document.getElementById('pola-gl');
  const lowEnd = (navigator.deviceMemory && navigator.deviceMemory < 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4);
  let gl = null;
  if (!reduce && !lowEnd && window.WebGL2RenderingContext) {
    try { gl = createPola(canvas); } catch (e) { console.warn('pola webgl off:', e.message); gl = null; }
  }
  if (!gl) { body.classList.add('no-gl'); spinBtn.hidden = true; }
  onScroll();

  function createPola(canvas) {
    const ctx = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!ctx) throw new Error('no webgl2');
    const g = ctx;

    const VS = `#version 300 es
      void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

    const FS = `#version 300 es
      precision highp float;
      uniform vec2 uRes; uniform vec2 uJit; uniform mat3 uInv; uniform vec3 uPos; uniform float uScale; uniform float uNight;
      out vec4 o;
      const float R = 0.95, W = 0.105, H = 0.165, C = 0.095, TAU = 6.2831853;

      float sdBody(vec3 q){
        vec2 d = vec2(length(q.xz) - R, q.y);
        vec2 b = abs(d) - vec2(W - C, H - C);
        return length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - C;
      }
      float sdWire(vec3 q, float r0, float y, float r1){ return length(vec2(length(q.xz) - r0, q.y - y)) - r1; }

      vec2 map(vec3 q){
        float bodyD = sdBody(q);
        float rr = length(q.xz);
        float ro = R + W;
        float shell = rr - ro;
        if (shell > 0.12 || abs(q.y) > 0.12) return vec2(bodyD, 1.0); // far from the silver band: skip it
        float a = atan(q.z, q.x);
        const float n = 32.0;
        float sec = TAU / n;
        float la = mod(a + sec * 0.5, sec) - sec * 0.5;           // beads
        vec3 lp = vec3(shell, q.y, la * ro);
        float bead = length(lp - vec3(0.006, 0.0, 0.0)) - 0.034;
        float lb = mod(a, sec) - sec * 0.5;                         // granules between beads
        vec3 gp = vec3(shell - 0.002, abs(q.y) - 0.034, lb * ro);
        float gran = length(gp) - 0.0135;
        float wire = min(sdWire(q, ro - 0.003, 0.064, 0.0105), sdWire(q, ro - 0.003, -0.064, 0.0105));
        float s = min(min(bead, gran), wire);
        return s < bodyD ? vec2(s, 2.0) : vec2(bodyD, 1.0);
      }

      vec3 nrm(vec3 p){
        const vec2 k = vec2(1.0, -1.0); const float e = 0.0006;
        return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x);
      }
      float ao(vec3 p, vec3 n){
        float occ = 0.0, w = 1.0;
        for (int i = 1; i <= 4; i++){ float h = 0.018 * float(i); occ += (h - map(p + n * h).x) * w; w *= 0.7; }
        return clamp(1.0 - 6.0 * occ, 0.0, 1.0);
      }
      vec3 env(vec3 d){
        float y = d.y;
        vec3 day = mix(vec3(0.30, 0.26, 0.22), mix(vec3(0.84, 0.80, 0.74), vec3(1.0, 0.98, 0.95), smoothstep(-0.1, 0.8, y)), smoothstep(-0.7, 0.05, y));
        day += vec3(2.4, 2.3, 2.15) * smoothstep(0.90, 0.985, dot(d, normalize(vec3(-0.55, 0.7, 0.55))));
        day += vec3(1.1, 1.08, 1.05) * smoothstep(0.93, 0.99, dot(d, normalize(vec3(0.85, 0.15, 0.5))));
        day += vec3(0.5) * smoothstep(0.6, 1.0, d.z) * 0.4;
        vec3 nt = mix(vec3(0.04, 0.012, 0.012), vec3(0.17, 0.055, 0.045), smoothstep(-0.4, 0.9, y));
        nt += vec3(2.8, 1.85, 0.85) * smoothstep(0.92, 0.99, dot(d, normalize(vec3(-0.6, 0.55, 0.5))));
        nt += vec3(1.5, 0.55, 0.30) * smoothstep(0.88, 0.98, dot(d, normalize(vec3(0.9, -0.1, 0.35))));
        nt += vec3(0.9, 0.6, 0.3) * smoothstep(0.95, 1.0, d.z) * 0.3;
        return mix(day, nt, uNight);
      }
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

      void main(){
        vec2 uv = (gl_FragCoord.xy + uJit - 0.5 * uRes) / uRes.y;
        vec3 ro = vec3(0.0, 0.0, 5.0);
        vec3 rd = normalize(vec3(uv, -2.2));
        vec3 oc = ro - uPos; float br = 1.2 * uScale;
        float b = dot(oc, rd); float h = b * b - (dot(oc, oc) - br * br);
        if (h < 0.0) { o = vec4(0.0); return; }
        h = sqrt(h);
        vec3 oro = uInv * (ro - uPos) / uScale, ord = uInv * rd;
        float t = max(-b - h, 0.0) / uScale, te = (-b + h) / uScale, m = 0.0;
        for (int i = 0; i < 110; i++){
          vec2 d = map(oro + ord * t);
          if (d.x < 0.0005) { m = d.y; break; }
          t += d.x * 0.85;
          if (t > te) break;
        }
        if (m == 0.0) { o = vec4(0.0); return; }
        vec3 po = oro + ord * t;
        vec3 no = nrm(po);
        vec3 n = normalize(transpose(uInv) * no);
        vec3 v = -rd; float ndv = clamp(dot(n, v), 0.0, 1.0);
        vec3 rf = reflect(rd, n);
        float occ = ao(po, no);
        vec3 col;
        vec3 L = normalize(vec3(-0.55, 0.7, 0.55));
        if (m < 1.5) {
          vec3 alb = mix(vec3(0.34, 0.010, 0.014), vec3(0.32, 0.008, 0.012), uNight);
          vec3 lc = mix(vec3(1.0, 0.96, 0.9), vec3(0.78, 0.5, 0.3), uNight);
          float dif = clamp(dot(n, L), 0.0, 1.0);
          float wrap = clamp((dot(n, L) + 0.5) / 1.5, 0.0, 1.0);
          col = alb * (env(n) * 0.2 + lc * (dif * 0.8 + wrap * 0.18));
          float F = 0.045 + 0.955 * pow(1.0 - ndv, 5.0);
          col += env(rf) * F * 0.7;
        } else {
          vec3 F0 = mix(vec3(0.96, 0.95, 0.93), vec3(1.0, 0.85, 0.6), uNight * 0.55);
          vec3 F = F0 + (1.0 - F0) * pow(1.0 - ndv, 5.0);
          vec3 e = mix(env(rf), env(normalize(rf + no * 0.3)), 0.3);
          col = e * F * 0.92;
        }
        col *= mix(0.45, 1.0, occ);
        col = pow(aces(col), vec3(1.0 / 2.2));
        o = vec4(col, 1.0);
      }`;

    const COPY = `#version 300 es
      precision highp float; uniform sampler2D uTex; out vec4 o;
      void main(){ o = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0); }`;

    const compile = (type, src) => {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
      return s;
    };
    const program = (fs) => {
      const p = g.createProgram();
      g.attachShader(p, compile(g.VERTEX_SHADER, VS)); g.attachShader(p, compile(g.FRAGMENT_SHADER, fs)); g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
      return p;
    };
    const P = program(FS), PC = program(COPY);
    const U = {}; ['uRes', 'uJit', 'uInv', 'uPos', 'uScale', 'uNight'].forEach((k) => (U[k] = g.getUniformLocation(P, k)));
    const uTex = g.getUniformLocation(PC, 'uTex');
    g.bindVertexArray(g.createVertexArray());

    const floatOK = !!g.getExtension('EXT_color_buffer_float');
    let tex = null, fbo = null, W = 0, H = 0;
    let dpr = Math.min(devicePixelRatio || 1, 1.5);
    function resize() {
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (w === W && h === H) return;
      W = canvas.width = w; H = canvas.height = h;
      if (tex) g.deleteTexture(tex);
      if (fbo) g.deleteFramebuffer(fbo);
      tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, tex);
      g.texStorage2D(g.TEXTURE_2D, 1, floatOK ? g.RGBA16F : g.RGBA8, W, H);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      fbo = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fbo);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete');
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      samples = 0; kick();
    }

    /* ----- poses: x/y in world units at the z=0 plane, rx tilts the bangle toward the camera, ry spins it, rz rolls it ----- */
    const HALF_H = 2.5 / 2.2;              // half of the visible height at z = 0
    const portrait = () => canvas.clientWidth / Math.max(1, canvas.clientHeight) < 1 || canvas.clientWidth < 820;
    function poseFor(i, turns) {
      const asp = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      const halfW = HALF_H * asp;
      const fit = (s) => Math.min(s, (0.88 * halfW) / 1.12, (0.9 * HALF_H) / 1.12);
      let p;
      if (portrait()) {
        p = [
          { x: 0, y: 0.1, s: 0.42, rx: 0.5, rz: 0.08 },
          { x: 0, y: HALF_H * 0.56, s: 0.36, rx: 0.5, rz: -0.38 },
          { x: 0, y: HALF_H * 0.5, s: 0.36, rx: 1.3, rz: 0.2 },
          { x: 0, y: HALF_H * 0.56, s: 0.36, rx: 0.75, rz: 0.5 },
        ][i];
        p = { ...p, s: Math.min(p.s, (0.72 * halfW) / 1.12) };
      } else {
        p = [
          { x: 0, y: 0.03, s: fit(0.54), rx: 0.42, rz: 0.08 },
          { x: halfW * 0.42, y: 0.0, s: fit(0.62), rx: 0.5, rz: -0.4 },
          { x: -halfW * 0.4, y: 0.0, s: fit(0.64), rx: 1.32, rz: 0.2 },
          { x: halfW * 0.4, y: -0.03, s: fit(0.6), rx: 0.75, rz: 0.5 },
        ][i];
      }
      return { ...p, ry: turns };
    }

    let target = 0, turns = 0.35;
    let cur = poseFor(0, turns), from = { ...cur }, to = { ...cur }, t0 = -1;
    let spinVel = 0, dragRx = 0, dragging = false;
    let night = 0, nightFrom = 0, nightTo = 0, nightT0 = -1;
    let samples = 0, raf = 0, visible = true;
    const MAX_SAMPLES = 14;
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const lerp = (a, b, t) => a + (b - a) * t;

    function goTo(i) {
      if (i < 0) return;
      const dir = Math.sign(i - target) || 1, dist = Math.max(1, Math.abs(i - target));
      target = i;
      turns += dir * Math.PI * 0.55 * dist;
      from = { ...cur }; to = poseFor(i, turns); t0 = performance.now();
      kick();
    }
    function setNight(v) { nightFrom = night; nightTo = v; nightT0 = performance.now(); kick(); }

    function update(now) {
      let moving = false;
      if (t0 >= 0) {
        const k = Math.min(1, (now - t0) / (LEN * 1000)), e = ease(k);
        for (const key of ['x', 'y', 's', 'rx', 'rz', 'ry']) cur[key] = lerp(from[key], to[key], e);
        if (k >= 1) t0 = -1;
        moving = true;
      }
      if (nightT0 >= 0) {
        const k = Math.min(1, (now - nightT0) / 1200);
        night = lerp(nightFrom, nightTo, ease(k));
        if (k >= 1) nightT0 = -1;
        moving = true;
      }
      if (!dragging && Math.abs(spinVel) > 0.0004) { cur.ry += spinVel; turns = cur.ry; to.ry = cur.ry; spinVel *= 0.95; moving = true; }
      else if (!dragging) spinVel = 0;
      if (dragging) moving = true;
      if (!dragging && Math.abs(dragRx) > 0.001) { dragRx *= 0.9; moving = true; } else if (!dragging) dragRx = 0;
      return moving;
    }

    // Halton (2,3) sub-pixel jitter for progressive anti-aliasing
    const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

    function draw() {
      const { x, y, s, rx, rz, ry } = cur;
      const ax = rx + dragRx;
      const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      // M = Rz * Rx * Ry (row-major). Uploading it un-transposed gives GLSL the inverse (M^T).
      const ry_ = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
      const rx_ = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
      const rz_ = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
      const mul = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
      const M = mul(rz_, mul(rx_, ry_));

      g.bindFramebuffer(g.FRAMEBUFFER, fbo);
      g.viewport(0, 0, W, H);
      g.useProgram(P);
      g.uniform2f(U.uRes, W, H);
      g.uniform2f(U.uJit, samples ? halton(samples, 2) - 0.5 : 0, samples ? halton(samples, 3) - 0.5 : 0);
      g.uniformMatrix3fv(U.uInv, false, M);
      g.uniform3f(U.uPos, x, y, 0);
      g.uniform1f(U.uScale, s);
      g.uniform1f(U.uNight, night);
      g.enable(g.BLEND);
      g.blendFunc(g.CONSTANT_ALPHA, g.ONE_MINUS_CONSTANT_ALPHA);
      g.blendColor(0, 0, 0, 1 / (samples + 1));
      g.drawArrays(g.TRIANGLES, 0, 3);
      g.disable(g.BLEND);

      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.useProgram(PC);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(uTex, 0);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }

    // Adaptive resolution: if the first moving frames are slow, drop to 1x.
    let slowFrames = 0, lastT = 0;
    function frame(now) {
      raf = 0;
      if (!visible) return;
      const moving = update(now);
      if (moving) samples = 0;
      if (samples < MAX_SAMPLES) {
        draw(); samples++;
        if (moving && lastT && now - lastT > 26 && dpr > 1) { if (++slowFrames > 20) { dpr = 1; slowFrames = 0; resize(); } } else slowFrames = Math.max(0, slowFrames - 1);
      }
      lastT = now;
      if (moving || samples < MAX_SAMPLES) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(frame); }

    /* ----- Turn it yourself: drag horizontally to spin, a little vertical tilt ----- */
    let lx = 0, ly = 0, lastMove = 0;
    canvas.classList.add('is-grab');
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; spinVel = 0; t0 = -1; canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-grabbing'); kick(); });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      cur.ry += dx * 0.012; turns = cur.ry; to = { ...to, ry: cur.ry };
      dragRx = Math.max(-0.5, Math.min(0.5, dragRx + dy * 0.004));
      spinVel = dx * 0.012; lastMove = performance.now();
    });
    const end = () => { if (!dragging) return; dragging = false; canvas.classList.remove('is-grabbing'); if (performance.now() - lastMove > 80) spinVel = 0; kick(); };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('lostpointercapture', end);
    spinBtn.addEventListener('click', () => { spinVel = 0.16; kick(); });

    new ResizeObserver(() => { resize(); from = { ...cur }; to = poseFor(Math.max(0, target), turns); t0 = performance.now() - LEN * 1000 + 1; kick(); }).observe(canvas);
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { samples = 0; kick(); } }).observe(story);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); body.classList.add('no-gl'); });

    resize();
    return { goTo, setNight };
  }
})();

/* Shop-by-category carousel: arrows page by visible cards, dots follow scroll. */
(() => {
  const list = document.querySelector('[data-sbc-list]');
  if (!list) return;
  const nav = document.querySelector('[data-sbc-nav]');
  const prev = document.querySelector('[data-sbc-prev]');
  const next = document.querySelector('[data-sbc-next]');
  const dotsEl = document.querySelector('[data-sbc-dots]');
  const cards = [...list.children];
  const step = () => (cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : list.clientWidth);
  const perView = () => Math.max(1, Math.round(list.clientWidth / step()));
  const dots = cards.map(() => dotsEl.appendChild(document.createElement('span')));
  const update = () => {
    const max = list.scrollWidth - list.clientWidth - 2;
    nav.hidden = max <= 0;
    prev.disabled = list.scrollLeft <= 2;
    next.disabled = list.scrollLeft >= max;
    const i = Math.min(cards.length - 1, Math.round(list.scrollLeft / step()));
    dots.forEach((d, j) => d.classList.toggle('is-on', j === i));
    dotsEl.style.display = max <= 0 ? 'none' : '';
  };
  prev.addEventListener('click', () => list.scrollBy({ left: -step() * perView() }));
  next.addEventListener('click', () => list.scrollBy({ left: step() * perView() }));
  list.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  addEventListener('resize', update);
  update();
})();
