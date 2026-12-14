/* The rest of the page, in the same dark: the photos come up in their bath and then stay whole, the hand is a lamp over them,
   the words change language under the hand, and a line of dust at the bottom keeps its own secret. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const isMobile = isTouch && Math.min(innerWidth, innerHeight) < 900;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------------------------------------------------------- the hand, shared by everything below */
  const hand = { x: innerWidth / 2, y: innerHeight / 2, lastMove: -10, has: false, gyroX: 0, gyroY: 0, gyro: false };
  function moveHand(x, y) { hand.x = x; hand.y = y; hand.lastMove = performance.now() / 1000; hand.has = true; }
  window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') moveHand(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t) moveHand(t.clientX, t.clientY); }, { passive: true });
  window.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) moveHand(t.clientX, t.clientY); }, { passive: true });
  if (isTouch && window.DeviceOrientationEvent) {
    const rad = Math.PI / 180;
    let roll = 0, lean = 0, base = null;
    window.addEventListener('deviceorientation', (e) => {
      if (e.beta == null || e.gamma == null) return;
      const b = e.beta * rad, g = e.gamma * rad;
      const gx = Math.cos(b) * Math.sin(g), gy = -Math.sin(b), gz = -Math.cos(b) * Math.cos(g);
      const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      let sx = gx, sy = gy;
      if (angle === 90) { sx = -gy; sy = gx; } else if (angle === 270 || angle === -90) { sx = gy; sy = -gx; } else if (angle === 180) { sx = -gx; sy = -gy; }
      const r = Math.atan2(sx, -sy) / rad, l = Math.atan2(-gz, -sy) / rad;
      if (!isFinite(r) || !isFinite(l)) return;
      if (base === null) { roll = r; lean = l; base = l; }
      roll = lerp(roll, r, 0.18); lean = lerp(lean, l, 0.18);
      hand.gyro = true; hand.gyroX = clamp(roll / 35, -1, 1); hand.gyroY = clamp((lean - base) / 30, -1, 1);
    }, true);
  }

  /* ---------------------------------------------------------------- the words: French, and English where the hand is */
  const flips = [];
  // on the French page the other words wait in data-en; on the English page they wait in data-fr
  for (const el of document.querySelectorAll('[data-en], [data-fr]')) {
    const fr = el.textContent, en = el.dataset.en || el.dataset.fr;
    if (!en || en === fr) continue;
    const away = el.dataset.en ? 'en' : 'fr', home = away === 'en' ? 'fr' : 'en';
    flips.push({ el, fr, en, home, away, state: 'fr', from: fr, to: fr, t0: 0, dur: 0, rect: null, lastSet: fr, seed: Math.random() * 1000 });
  }
  for (const el of document.querySelectorAll('[data-alt]')) {
    const wordEls = Array.from(el.querySelectorAll('.title-word'));
    const alt = el.dataset.alt.split(' ');
    if (!wordEls.length || alt.length !== wordEls.length) continue;
    const words = wordEls.map((w, i) => {
      const bands = Array.from(w.querySelectorAll('.band')).map((b) => {
        const iEl = b.querySelector('i');
        let textNode = Array.from(b.childNodes).find((n) => n.nodeType === 3);
        if (!textNode) { textNode = document.createTextNode(''); b.insertBefore(textNode, b.firstChild); }
        return { textNode, iEl };
      });
      const b0 = bands[0];
      const from = b0 ? (b0.textNode.data + (b0.iEl ? b0.iEl.textContent : '')).trim() : w.textContent.trim();
      return { from, to: alt[i], bands, last: from, seed: Math.random() * 1000 };
    });
    const fr = words.map((w) => w.from).join(' '), en = words.map((w) => w.to).join(' ');
    flips.push({ el, fr, en, state: 'fr', from: fr, to: fr, t0: 0, dur: 0, rect: null, lastSet: fr, seed: Math.random() * 1000, words, noLang: true });
  }
  const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÉÀ', LOWER = 'abcdefghijklmnopqrstuvwxyzéèàùç', OTHER = '.,;:-·';
  const reachR = isTouch ? 56 : 72;
  const range = document.createRange();
  let flipRectsAt = -1;
  function flipRects(now) {
    if (now - flipRectsAt < 0.12) return;
    flipRectsAt = now;
    for (const f of flips) { range.selectNodeContents(f.el); f.rect = Array.from(range.getClientRects()); }
  }
  function flipTargets(now) {
    if (!hand.has) return;
    for (const f of flips) {
      if (!f.rect || !f.rect.length) continue;
      let d = 1e9;
      for (const r of f.rect) {
        if (r.width === 0 && r.height === 0) continue;
        const dx = Math.max(r.left - hand.x, 0, hand.x - r.right), dy = Math.max(r.top - hand.y, 0, hand.y - r.bottom);
        d = Math.min(d, Math.hypot(dx, dy));
      }
      const want = d < reachR ? 'en' : d > reachR * 1.6 ? 'fr' : f.state;
      if (want !== f.state) {
        f.state = want; f.from = f.lastSet; f.to = want === 'en' ? f.en : f.fr;
        f.t0 = now; f.dur = clamp(0.35 + Math.max(f.from.length, f.to.length) * 0.012, 0.45, 1.1);
        if (!f.noLang) f.el.setAttribute('lang', want === 'en' ? f.away : f.home);
      }
    }
  }
  function scramble(f, now) { return scrambleStr(f.from, f.to, clamp((now - f.t0) / f.dur, 0, 1), f.seed, now); }
  function scrambleStr(from, to, p, seed, now) {
    if (p >= 1) return to;
    const L = Math.max(from.length, to.length);
    const tick = Math.floor(now * 24);
    let out = '';
    for (let i = 0; i < L; i++) {
      const settle = i / L;                          // the letters settle from left to right
      const q = (p * 1.35 - settle) * 3.0;           // local progress for this letter
      const target = to[i] || '';
      if (q >= 1) { out += target; continue; }
      if (q <= 0) { out += from[i] || (target ? ' ' : ''); continue; }
      if (!target && q > 0.5) continue;
      if (target === ' ' || from[i] === ' ') { out += ' '; continue; }
      const h = Math.sin((i + 1) * 12.9898 + tick * 78.233 + seed) * 43758.5453;
      const ref = target || from[i] || 'a';
      const set = /[A-ZÀ-Ý]/.test(ref) ? UPPER : /[a-zà-ÿ]/.test(ref) ? LOWER : OTHER;
      out += set[Math.floor((h - Math.floor(h)) * set.length)];
    }
    return out;
  }
  function flipFrame(now) {
    if (!flips.length) return;
    flipRects(now);
    flipTargets(now);
    for (const f of flips) {
      if (f.lastSet === f.to && now - f.t0 > f.dur) continue;
      if (f.words) {
        const p = clamp((now - f.t0) / f.dur, 0, 1), toEn = f.state === 'en';
        const parts = [];
        for (const w of f.words) {
          const s = scrambleStr(toEn ? w.from : w.to, toEn ? w.to : w.from, p, w.seed, now);
          parts.push(s);
          if (s === w.last) continue;
          w.last = s;
          for (const b of w.bands) {
            if (b.iEl) { b.textNode.data = s.slice(0, -1); b.iEl.textContent = s.slice(-1); }
            else b.textNode.data = s;
          }
        }
        f.lastSet = parts.join(' ');
        continue;
      }
      const s = scramble(f, now);
      if (s !== f.lastSet) { f.el.textContent = s; f.lastSet = s; }
    }
  }

  /* ---------------------------------------------------------------- the cut letters never hold still */
  const life = [];
  const sn = (t, s) => (Math.sin(t * 1.0 + s) * 0.5 + Math.sin(t * 2.3 + s * 1.7) * 0.3 + Math.sin(t * 0.37 + s * 0.3) * 0.2);
  function collectWords() {
    for (const w of document.querySelectorAll('.title-word')) {
      if (w.__life) continue;
      const bands = ['.band-top', '.band-mid', '.band-base'].map((c) => w.querySelector(c));
      if (bands.some((b) => !b)) continue;
      const iEl = w.querySelector('i');
      const L = { w, bands, iEl, seed: Math.random() * 100, x: [0, 0, 0], v: [0, 0, 0], cutV: [0, 0], cutK: [0, 0], spread: 0, nextKnock: performance.now() / 1000 + 2 + Math.random() * 5, turn: null, nextTurn: performance.now() / 1000 + 8 + Math.random() * 14, flip: w.closest('[data-alt]') };
      w.__life = L;
      life.push(L);
      for (const b of bands) b.addEventListener('animationend', (e) => { if (/-in$/.test(e.animationName)) b.classList.add('alive'); });
      if (iEl) iEl.addEventListener('animationend', (e) => { if (e.animationName === 'turn-round') iEl.classList.add('alive'); });
    }
  }
  function wordsSleep(root) {
    for (const L of life) {
      if (!root.contains(L.w)) continue;
      for (const b of L.bands) { b.classList.remove('alive'); b.style.transform = ''; b.style.clipPath = ''; }
      if (L.iEl) { L.iEl.classList.remove('alive'); L.iEl.style.transform = ''; }
      L.x = [0, 0, 0]; L.v = [0, 0, 0]; L.cutV = [0, 0]; L.cutK = [0, 0]; L.turn = null;
    }
  }
  function lifeFrame(now, dt) {
    for (const L of life) {
      if (!L.bands[0].classList.contains('alive')) continue;
      const r = L.w.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.width === 0) continue;
      const near = L.flip ? flips.find((f) => f.el === L.flip) : null;
      L.spread = lerp(L.spread, near && near.state === 'en' ? 1 : 0, 1 - Math.exp(-dt / 0.5));
      const t = now, s = L.seed, sp = 1 + 2.2 * L.spread;
      // now and then one slice gets knocked, and springs back
      if (now > L.nextKnock) {
        L.nextKnock = now + 2.5 + Math.random() * 6;
        const which = Math.floor(Math.random() * 3);
        if (Math.random() < 0.72) L.v[which] += (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.9);
        else L.cutV[Math.floor(Math.random() * 2)] += (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 40);
      }
      for (let i = 0; i < 3; i++) { L.v[i] += (-L.x[i] * 110 - L.v[i] * 10) * dt; L.x[i] += L.v[i] * dt; }
      for (let i = 0; i < 2; i++) { L.cutV[i] += (-L.cutK[i] * 110 - L.cutV[i] * 10) * dt; L.cutK[i] += L.cutV[i] * dt; }
      const c1 = clamp(40 + 5 * sp * sn(t * 0.11, s) + L.cutK[0], 22, 56);
      const c2 = clamp(66 + 5 * sp * sn(t * 0.09, s + 7) + L.cutK[1], c1 + 10, 86);
      const xs = [
        0.035 * sp * sn(t * 0.17, s + 1) - 0.045 * L.spread + L.x[0],
        0.06 + 0.05 * sp * sn(t * 0.13, s + 2) + L.x[1],
        0.03 * sp * sn(t * 0.15, s + 3) + 0.045 * L.spread + L.x[2]
      ];
      const clips = [`inset(0 0 ${(100 - c1 + 1).toFixed(2)}% 0)`, `inset(${(c1 + 1).toFixed(2)}% 0 ${(100 - c2 + 1).toFixed(2)}% 0)`, `inset(${(c2 + 1).toFixed(2)}% 0 0 0)`];
      for (let i = 0; i < 3; i++) { L.bands[i].style.transform = `translateX(${xs[i].toFixed(4)}em)`; L.bands[i].style.clipPath = clips[i]; }
      // the last letter turns round, looks at you, and turns back
      if (L.iEl && L.iEl.classList.contains('alive')) {
        if (!L.turn && now > L.nextTurn) { L.turn = { t0: now }; L.nextTurn = now + 10 + Math.random() * 16; }
        if (L.turn) {
          const a = now - L.turn.t0;
          let sx;
          if (a < 0.7) sx = Math.cos(a / 0.7 * Math.PI) * -1;           // -1 -> 1
          else if (a < 2.1) sx = 1;
          else if (a < 2.8) sx = Math.cos((a - 2.1) / 0.7 * Math.PI);    // 1 -> -1
          else { sx = -1; L.turn = null; }
          L.iEl.style.transform = `scaleX(${(Math.abs(sx) < 0.04 ? 0.04 * Math.sign(sx || 1) : sx).toFixed(3)})`;
        }
      }
    }
  }
  collectWords();
  if ('MutationObserver' in window) {
    new MutationObserver((muts) => { for (const m of muts) { if (m.target.classList && m.target.classList.contains('leave')) wordsSleep(m.target); } }).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
  }

  /* ---------------------------------------------------------------- the photos: each one comes up in its bath, once, and then stays whole; after that it has a depth, and the hand moves the eye */
  const section = document.querySelector('.archive');
  const viewer = document.getElementById('viewer'), stage = document.getElementById('viewer-image');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const links = section ? Array.from(section.querySelectorAll('.photo-link')) : [];
  const photos = links.map((link, i) => {
    // the little picture is cut from the whole one: data-crop says where
    const c = (link.dataset.crop || '').trim().split(/\s+/).map(Number);
    const known = c.length === 4 && c.every((n) => isFinite(n)) && c[2] > 0 && c[3] > 0;
    return {
      i, link, img: link.querySelector('img'), crop: known ? c : [0, 0, 1, 1], shape: known ? 4 / 3 * c[3] / c[2] : 0,
      state: 0, due: -1, t: 0, acc: 0, simT: 0, seed: Math.random() * 100, dir: [1, 0], out: [1, 0],
      tex: null, tw: 4, th: 3, sim: null, cv: null, ctx: null, on: false, full: null, relief: null, lit: 0, ex: 0, ey: 0
    };
  });
  const DEV = 3.1, STEP = 1 / 120, SW = 176, SH = 132, QUICK = 2.8, BLEACH = 0.22;
  const SLOT = [0.090, 0.102, 0.086], BED = [0.055, 0.063, 0.051], SAFE = [0.70, 0.24, 0.07];
  let gl = null, glc = null, progs = {}, quadVao = null, floatOK = false, archiveOn = false, near = false, inView = false, lastNow = 0;
  let blank = null, view = null, laid = '', tiltX = 0, tiltY = 0, tiltAt = -10;

  const NOISE = `
  vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
  float snoise(vec2 v){
    const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
    vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx);
    vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
    vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
    vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
    vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0); m=m*m; m=m*m;
    vec3 x=2.0*fract(p*C.www)-1.0; vec3 h=abs(x)-0.5; vec3 ox=floor(x+0.5); vec3 a0=x-ox;
    m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
    vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw; return 130.0*dot(m,g);
  }
  float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }`;

  // a small map read softly: a curve through its texels instead of straight lines between them
  const SOFT = `
  vec4 soft(sampler2D s, vec2 uv, vec2 size){
    vec2 p = uv * size - 0.5, i = floor(p), f = p - i, f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 a = (i - 0.5 + w1 / g0) / size, b = (i + 1.5 + w3 / g1) / size;
    return g0.y * (g0.x * textureLod(s, a, 0.0) + g1.x * textureLod(s, vec2(b.x, a.y), 0.0))
         + g1.y * (g0.x * textureLod(s, vec2(a.x, b.y), 0.0) + g1.x * textureLod(s, b, 0.0));
  }`;

  const QUAD_VS = `#version 300 es
  layout(location = 0) in vec2 aPos; out vec2 vUv;
  void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  // the bath: developer is poured across the sheet, carried by the flow, spread through the film of liquid,
  // and used up fastest where the picture is darkest; the tray is rocked, then the print is lifted and the bath runs off.
  // r = developer, g = how far the paper has come, b = the liquid over it, a = how long this place has been out of it
  const BATH_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  uniform sampler2D uPrev, uTex; uniform vec2 uTexel, uDir, uOut; uniform vec4 uCrop;
  uniform float uT, uDt, uSeed, uAspect;
  ${NOISE}
  void main(){
    vec4 s0 = texture(uPrev, vUv);
    vec2 q = vec2(vUv.x * uAspect, vUv.y);
    float pour = 1.0 - smoothstep(0.8, 1.2, uT), lift = smoothstep(2.1, 2.3, uT);
    float rock = sin(uT * 5.2 + uSeed) * (1.0 - pour) * (1.0 - lift);
    vec2 eddy = vec2(snoise(q * 2.1 + vec2(uSeed, uT * 0.32)), snoise(q * 2.1 + vec2(uT * 0.27, -uSeed)));
    vec2 vel = uDir * (2.0 * pour + 0.3 * rock) + uOut * 2.8 * lift + eddy * (0.16 + 0.3 * pour + 0.3 * lift);
    vec2 src = vUv - vel * uDt * vec2(1.0 / uAspect, 1.0);
    vec2 over = (src - clamp(src, 0.0, 1.0)) * vec2(uAspect, 1.0);
    vec4 sa = texture(uPrev, clamp(src, 0.0, 1.0));
    float c = sa.r, film = sa.b;
    if (over != vec2(0.0)) {                           // what comes in over the edge: fresh developer, or air
      if (lift > 0.0) { if (dot(over, uOut) < 0.0) film = 0.0; }
      else if (pour > 0.02 && dot(over, uDir) < 0.0) { film = 1.0; c = 1.0; }
    }
    float lap = texture(uPrev, vUv + vec2(uTexel.x, 0.0)).r + texture(uPrev, vUv - vec2(uTexel.x, 0.0)).r
              + texture(uPrev, vUv + vec2(0.0, uTexel.y)).r + texture(uPrev, vUv - vec2(0.0, uTexel.y)).r - 4.0 * s0.r;
    c += 0.1 * lap;
    float d = s0.g;
    vec2 tuv = uCrop.xy + vec2(vUv.x, 1.0 - vUv.y) * uCrop.zw;
    float E = 1.0 - dot(textureLod(uTex, tuv, 1.5).rgb, vec3(0.299, 0.587, 0.114));   // the light this place was given: the dark of the picture
    float under = smoothstep(0.2, 0.6, film);
    float rate = 2.4 * c * under * (1.0 - d) * (0.5 + 0.9 * E);
    d += rate * uDt;
    c -= rate * uDt * (0.15 + 0.6 * E);
    c += (1.0 - c) * uDt * 0.9 * under * (1.0 - pour);
    d += (1.0 - d) * uDt * 6.0 * smoothstep(1.7, 2.05, uT);
    if (uT < 2.1) film = max(film, smoothstep(1.2, 1.45, uT));
    film *= 1.0 - smoothstep(2.85, 3.02, uT);
    // the clock starts at the very moment the edge of the liquid passes, not at the next tick
    float aired = 0.0;
    if (lift > 0.0 && film < 0.46) aired = s0.b >= 0.46 ? uDt * 7.0 * (0.46 - film) / max(s0.b - film, 0.0001) : s0.a + uDt * 7.0;
    o = vec4(clamp(c, 0.0, 1.0), clamp(d, 0.0, 1.0), clamp(film, 0.0, 1.0), clamp(aired, 0.0, 1.0));
  }`;

  // the print: a sheet under the safelight, the silver coming up through the liquid,
  // and the colours only where the bath has run off
  const PRINT_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  uniform sampler2D uTex, uState; uniform vec2 uRes, uSim; uniform vec4 uCrop; uniform vec3 uSlot, uSafe;
  uniform float uT, uP, uSeed, uIn, uBleach, uDry;
  ${NOISE}
  ${SOFT}
  float skin(vec2 q, float film){
    return film * (0.75 * snoise(q * 1.9 + vec2(uT * 0.3, uSeed)) + 0.2 * snoise(q * 4.3 - vec2(uSeed, uT * 0.42)));
  }
  void main(){
    float aspect = uRes.x / uRes.y;
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    vec2 q = vec2(uv.x * aspect, uv.y);
    vec4 st = soft(uState, vUv, uSim);
    float done = smoothstep(0.9, 0.985, uP);
    float film = st.b, wet = smoothstep(0.3, 0.62, film), liquid = wet * (1.0 - done) * (1.0 - uDry);
    // the liquid has a skin, and the picture bends under it
    float e = 2.0 / uRes.y, s0 = skin(q, film);
    vec2 slope = vec2(skin(q + vec2(e, 0.0), film) - s0, skin(q + vec2(0.0, e), film) - s0) / e;
    vec2 bent = uv - slope * 0.0017 * liquid * vec2(1.0 / aspect, 1.0);
    vec3 photo = texture(uTex, uCrop.xy + clamp(bent, 0.0, 1.0) * uCrop.zw, -0.35).rgb;
    float L = dot(photo, vec3(0.299, 0.587, 0.114));
    // the silver comes up everywhere at once, faint, then deeper; each grain a little before or after its neighbour
    vec2 px = gl_FragCoord.xy;
    float grain = mix(hash12(px + uSeed * 17.0), snoise(px / 2.3 + uSeed * 3.0) * 0.5 + 0.5, 0.42) - 0.5;
    float d = st.g;
    float f = clamp(d * (1.0 + 1.1 * grain * (1.0 - d)), 0.0, 1.0);
    f = mix(f, 1.0, max(smoothstep(0.6, 0.71, uP), done));
    if (uBleach > 0.0) f *= 1.0 - smoothstep(0.0, 1.0, uBleach * 1.3 + grain * 0.3);
    // under the safelight there is no colour, only how dark the silver has gone, and it looks darker than it is
    float seen = 1.0 - (1.0 - pow(L, 1.9)) * f;
    vec2 c = q - vec2(0.36 * aspect, 0.3);
    float pool = 1.0 - 0.3 * smoothstep(0.0, 1.3, length(c));
    vec3 under = uSafe * seen * pool * (1.0 - 0.14 * wet);
    // the lights come on where the bath has run off
    float dry = max(max(smoothstep(0.0, 1.0, st.a) * smoothstep(0.66, 0.7, uP), done), uDry);
    vec3 col = mix(under, mix(vec3(0.95, 0.94, 0.9), photo, f), dry);
    // the liquid catches the light on its slopes, and along its edge
    vec3 n = normalize(vec3(-slope * 0.11, 1.0));
    float glint = pow(max(dot(n, normalize(vec3(-0.36, -0.5, 0.79))), 0.0), 220.0);
    vec2 gf = vec2(dFdx(film), dFdy(film)) * uRes.y;
    float rim = exp(-pow((film - 0.46) / 0.085, 2.0)) * smoothstep(2.0, 8.0, length(gf)) * (1.0 - done) * (1.0 - uDry);
    col += mix(uSafe * 1.5, vec3(1.0, 0.97, 0.9), dry) * (glint * 0.1 * liquid + rim * 0.34);
    o = vec4(mix(uSlot, col, uIn), 1.0);
  }`;

  // the relief map arrives coarse, in steps: this smooths each surface without letting it bleed over an edge into the next
  const SMOOTH_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  uniform sampler2D uSrc; uniform vec2 uStep;
  void main(){
    float c = texture(uSrc, vUv).r, sum = c, total = 1.0;
    for (int i = 1; i <= 8; i++) {
      float w = exp(-float(i * i) / 30.0);
      for (int s = -1; s <= 1; s += 2) {
        float v = texture(uSrc, vUv + uStep * float(i * s)).r;
        float k = w * (1.0 - smoothstep(0.01, 0.028, abs(v - c)));
        sum += v * k; total += k;
      }
    }
    o = vec4(sum / total, 0.0, 0.0, 1.0);
  }`;

  // the depth: the picture is a scene again. The eye moves a little to one side, the ray through each pixel leans,
  // and we walk along it from the front until it meets what stands there; so the near things slide over the far ones
  const DEEP_FS = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  uniform sampler2D uTex, uRelief; uniform vec2 uRes, uEye; uniform vec4 uCrop, uPart;
  uniform float uLit, uReach;
  float relief(vec2 uv){ return textureLod(uRelief, uPart.xy + clamp(uv, 0.0, 1.0) * uPart.zw, 0.0).r; }
  void main(){
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    vec2 p = (uv - 0.5) / (1.0 + 0.035 * uLit) + 0.5;                // a small step closer, so there is room to look round the edges
    vec2 lean = uEye * uLit * uReach * vec2(uRes.y / uRes.x, 1.0);
    float za = 1.0, zb = 0.0;                                        // still in front of the scene at za; inside it by zb
    for (int i = 1; i <= 16; i++) {
      float z = 1.0 - float(i) / 16.0;
      if (z <= relief(p + lean * (z - 0.5))) { zb = z; break; }
      za = z;
    }
    for (int i = 0; i < 5; i++) {                                    // then close in on the place where it went in
      float z = 0.5 * (za + zb);
      if (z <= relief(p + lean * (z - 0.5))) zb = z; else za = z;
    }
    vec2 at = p + lean * (0.5 * (za + zb) - 0.5);
    // on the steep side of something near there is nothing to show: it was hidden when the picture was taken. Take what lies just behind
    float far = length(lean);
    if (far > 0.0) {
      vec2 along = lean / far * 1.5 / (vec2(textureSize(uRelief, 0)) * uPart.zw);
      float ahead = relief(at + along), behind = relief(at - along);
      at += along * (ahead < behind ? 2.0 : -2.0) * smoothstep(0.05, 0.16, abs(ahead - behind)) * min(far / 0.008, 1.0);
    }
    vec2 fine = uCrop.zw * 0.78;                                     // as sharp as the plain picture, even where the ray jumps from near to far
    o = vec4(textureGrad(uTex, uCrop.xy + clamp(at, 0.0, 1.0) * uCrop.zw, dFdx(p) * fine, dFdy(p) * fine).rgb, 1.0);
  }`;

  function compile(type, src) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  class Program {
    constructor(vs, fs) {
      this.p = gl.createProgram();
      gl.attachShader(this.p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(this.p, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(this.p);
      if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.p));
      this.u = {};
      const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(this.p, i); this.u[info.name] = { loc: gl.getUniformLocation(this.p, info.name), type: info.type }; }
    }
    use() { gl.useProgram(this.p); return this; }
    set(vals) {
      for (const k in vals) {
        const u = this.u[k]; if (!u) continue; const v = vals[k];
        switch (u.type) {
          case gl.FLOAT: gl.uniform1f(u.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
          case gl.INT: case gl.SAMPLER_2D: gl.uniform1i(u.loc, v); break;
        }
      }
      return this;
    }
  }
  const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); return unit; };
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  function quad() { gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null); }
  function createFBO(w, h, fill) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (floatOK) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo');
    gl.clearColor(fill ? fill[0] : 0, fill ? fill[1] : 0, fill ? fill[2] : 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, fbo, dispose() { gl.deleteTexture(texture); gl.deleteFramebuffer(fbo); } };
  }
  function createBath(wet) {                             // a dry sheet, or one already under the liquid
    let a = createFBO(SW, SH, wet ? [1, 0, 1] : null), b = createFBO(SW, SH, wet ? [1, 0, 1] : null);
    return { get read() { return a; }, get write() { return b; }, swap() { const t = a; a = b; b = t; }, dispose() { a.dispose(); b.dispose(); } };
  }
  function textureFrom(im, plain) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, plain ? gl.NONE : gl.BROWSER_DEFAULT_WEBGL);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    if (!plain) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, plain ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  function reliefFrom(im) {
    const w = im.naturalWidth, h = im.naturalHeight, raw = textureFrom(im, true);
    let out = raw;
    if (floatOK) {
      const a = createFBO(w, h), b = createFBO(w, h);
      gl.disable(gl.BLEND);
      const pass = (src, dst, step) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo); gl.viewport(0, 0, w, h); progs.smooth.use().set({ uSrc: bind(0, src), uStep: step }); quad(); };
      pass(raw, a, [1 / w, 0]); pass(a.texture, b, [0, 1 / h]);
      pass(b.texture, a, [1 / w, 0]); pass(a.texture, b, [0, 1 / h]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteTexture(raw); a.dispose(); gl.deleteFramebuffer(b.fbo);
      out = b.texture;
    }
    gl.bindTexture(gl.TEXTURE_2D, out);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return out;
  }
  const loaded = (im) => (im.complete && im.naturalWidth ? Promise.resolve() : new Promise((res, rej) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', rej, { once: true }); }))
    .then(() => (im.decode ? im.decode().catch(() => {}) : null));
  function need(w, h) {
    if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); }
  }
  const show = (p) => { if (!p.on) { p.on = true; p.cv.classList.add('on'); } };
  const hide = (p) => { if (p.on) { p.on = false; p.cv.classList.remove('on'); } };

  // if anything goes wrong, the photos simply stay photos
  function giveUp() {
    archiveOn = false; view = null;
    if (section) section.classList.remove('live');
    if (viewer) viewer.classList.remove('printing');
    for (const p of photos) { p.link.classList.remove('fixed'); p.on = false; if (p.cv) { p.cv.remove(); p.cv = null; } }
    if (glc) glc.remove();
    gl = null;
  }

  function startArchive() {
    if (archiveOn || !section || !photos.length) return;
    try {
      glc = document.createElement('canvas');
      glc.width = 16; glc.height = 16;
      glc.className = 'viewer-live'; glc.setAttribute('aria-hidden', 'true');
      gl = glc.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('gl');
      floatOK = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      progs.bath = new Program(QUAD_VS, BATH_FS);
      progs.print = new Program(QUAD_VS, PRINT_FS);
      progs.smooth = new Program(QUAD_VS, SMOOTH_FS);
      progs.deep = new Program(QUAD_VS, DEEP_FS);
      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
      const dot = (r, g, b) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, 0]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        return t;
      };
      blank = { dry: dot(0, 0, 0), wet: dot(255, 0, 255), done: dot(255, 255, 255) };
      for (const p of photos) {
        p.cv = document.createElement('canvas');
        p.cv.className = 'photo-live'; p.cv.setAttribute('aria-hidden', 'true');
        p.ctx = p.cv.getContext('2d');
        if (!p.ctx) throw new Error('2d');
      }
    } catch (e) { giveUp(); return; }
    glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); giveUp(); }, false);
    for (const p of photos) {
      p.img.after(p.cv);
      p.img.loading = 'eager';
      // every sheet is poured from its own side, and tipped its own way
      const a = (Math.random() - 0.5) * 0.9, b = a + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.7);
      p.dir = [Math.cos(a), Math.sin(a)]; p.out = [Math.cos(b), Math.sin(b)];
      loaded(p.img).then(() => { if (gl) { p.tex = textureFrom(p.img); p.tw = p.img.naturalWidth; p.th = p.img.naturalHeight; } }).catch(() => { if (p.state !== 2) fix(p); });
      p.link.addEventListener('pointerenter', () => wantFull(p), { passive: true });
      p.link.addEventListener('touchstart', () => wantFull(p), { passive: true });
    }
    if ('IntersectionObserver' in window) {
      const seen = new IntersectionObserver((entries) => {
        const now = performance.now() / 1000;
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const p = photos.find((x) => x.link === en.target);
          seen.unobserve(en.target);
          if (!p || p.due >= 0) continue;
          const r = en.boundingClientRect;
          p.due = now + 0.08 + 0.55 * clamp(r.left / innerWidth, 0, 1) + (r.top < innerHeight * 0.75 ? 0.45 * clamp(r.top / innerHeight, 0, 1) : 0);
          sure(p);
        }
      }, { threshold: 0.3 });
      for (const p of photos) seen.observe(p.link);
    } else { for (const p of photos) { p.due = 0; sure(p); } }
    if (viewer && stage) {
      viewer.appendChild(glc);
      const of = (link) => photos.find((p) => p.link === link);
      viewer.addEventListener('viewer:open', (e) => openPrint(of(e.detail.link)));
      viewer.addEventListener('viewer:step', (e) => stepPrint(of(e.detail.from), of(e.detail.link)));
      viewer.addEventListener('close', closePrint);
    }
    section.classList.add('live');
    archiveOn = true;
  }

  /* the developing */
  function sure(p) {                                     // whatever happens, a photo that has been seen is not left in the dark
    setTimeout(() => { if (p.state === 2 || !archiveOn) return; if (document.hidden) sure(p); else fix(p); }, 9000);
  }
  function beginDevelop(p) {
    p.state = 1; p.t = 0; p.acc = 0; p.simT = 0;
    p.sim = createBath(false);
  }
  function fix(p) {
    p.state = 2;
    p.link.classList.add('fixed');
    hide(p);
    if (p.sim) { p.sim.dispose(); p.sim = null; }
    if (fine) setTimeout(() => wantRelief(p), 300 + p.i * 160);
  }
  function coverCrop(tw, th, shape) {
    const ta = tw / th;
    return ta > shape ? [(1 - shape / ta) / 2, 0, shape / ta, 1] : [0, (1 - ta / shape) / 2, 1, ta / shape];
  }
  function stir(o, tex, crop, shape) {                   // one small moment in the tray
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.sim.write.fbo);
    gl.viewport(0, 0, SW, SH);
    gl.disable(gl.BLEND);
    progs.bath.use().set({ uPrev: bind(0, o.sim.read.texture), uTex: bind(1, tex), uTexel: [1 / SW, 1 / SH], uDir: o.dir, uOut: o.out, uCrop: crop, uT: o.simT, uDt: STEP, uSeed: o.seed, uAspect: shape });
    quad();
    o.sim.swap();
    o.simT += STEP;
  }
  function print(w, h, tex, state, crop, slot, now, o) { // the sheet as it looks right now, drawn into the corner of the working canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    progs.print.use().set({
      uTex: bind(0, tex), uState: bind(1, state), uRes: [w, h], uSim: state === blank.dry || state === blank.wet || state === blank.done ? [1, 1] : [SW, SH],
      uCrop: crop, uSlot: slot, uSafe: SAFE, uT: now % 600, uP: o.P, uSeed: o.seed, uIn: o.fade == null ? 1 : o.fade, uBleach: o.bleach || 0, uDry: o.dry || 0
    });
    quad();
  }
  function frameOf(p, r) {                               // the little canvas, as sharp as the screen
    const k = Math.min(Math.max(devicePixelRatio || 1, Math.sqrt(72000 / (r.width * r.height))), 3);
    const w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
    if (p.cv.width !== w || p.cv.height !== h) { p.cv.width = w; p.cv.height = h; }
    need(w, h);
    return [w, h];
  }
  function develop(p, now, dt) {
    p.t += dt;
    p.acc = Math.min(p.acc + dt, 0.1);
    const r = p.link.getBoundingClientRect();
    const crop = coverCrop(p.tw, p.th, r.width / Math.max(1, r.height));
    while (p.acc >= STEP) { stir(p, p.tex, crop, r.width / Math.max(1, r.height)); p.acc -= STEP; }
    const P = clamp(p.t / DEV, 0, 1);
    if (r.width > 2 && r.bottom > -40 && r.top < innerHeight + 40) {
      const [w, h] = frameOf(p, r);
      print(w, h, p.tex, p.sim.read.texture, crop, SLOT, now, { P, seed: p.seed, fade: smooth(p.t / 0.22) });
      p.ctx.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h);
      show(p);
    }
    if (P >= 1) fix(p);
  }

  /* the depth under the hand */
  function wantRelief(p) {
    if (p.relief || !gl) return p.relief;
    const d = p.relief = { tex: null };
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { if (!gl) return; try { d.tex = reliefFrom(im); } catch (e) { d.tex = null; } };
    im.src = p.link.href.replace(/\.\w+$/, '-depth.png');
    return d;
  }
  function look(w, h, tex, crop, part, relief, eye, lit, reach) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    progs.deep.use().set({ uTex: bind(0, tex), uRelief: bind(1, relief), uRes: [w, h], uCrop: crop, uPart: part, uEye: eye, uLit: lit, uReach: reach });
    quad();
  }
  function depthOver(p, now, dt) {                       // a little print in the row, and the hand somewhere near it (or the phone tilting)
    const awake = fine ? hand.has && now - hand.lastMove < 4 : now - tiltAt < 2;
    if (!awake && p.lit === 0) return;
    const r = p.link.getBoundingClientRect(), seen = r.width > 2 && r.bottom > 0 && r.top < innerHeight;
    const d = seen ? wantRelief(p) : p.relief;
    let want = 0, tx = 0, ty = 0;
    if (awake && seen && d && d.tex && p.tex) {
      if (fine) {
        const dx = Math.max(r.left - hand.x, 0, hand.x - r.right), dy = Math.max(r.top - hand.y, 0, hand.y - r.bottom);
        want = clamp(1 - Math.hypot(dx, dy) / (r.width * 0.7), 0, 1);
        tx = clamp((hand.x - r.left) / r.width * 2 - 1, -1.4, 1.4); ty = clamp((hand.y - r.top) / r.height * 2 - 1, -1.4, 1.4);
      } else { want = 1; tx = hand.gyroX * 1.2; ty = hand.gyroY * 1.2; }
    }
    p.lit += (want - p.lit) * (1 - Math.exp(-dt / (want > p.lit ? 0.22 : 0.5)));
    if (p.lit < 0.01 && want === 0) { p.lit = 0; hide(p); return; }
    if (!seen || !d || !d.tex) return;
    if (!p.on) { p.ex = tx; p.ey = ty; }
    else if (want > 0) { const k = 1 - Math.exp(-dt / 0.09); p.ex += (tx - p.ex) * k; p.ey += (ty - p.ey) * k; }
    const [w, h] = frameOf(p, r);
    const crop = coverCrop(p.tw, p.th, r.width / r.height), c = p.crop;
    look(w, h, p.tex, crop, [c[0] + crop[0] * c[2], c[1] + crop[1] * c[3], crop[2] * c[2], crop[3] * c[3]], d.tex, [p.ex, p.ey], smooth(p.lit), 0.055);
    p.ctx.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h);
    show(p);
  }

  /* the big print in the viewer: a fresh sheet, a quick bath, and then the depth again */
  function wantFull(p) {
    if (!p || p.full) return p && p.full;
    const im = new Image();
    im.decoding = 'async';
    const f = p.full = { im, tex: null, w: 0, h: 0, ready: false, failed: false };
    im.onload = () => { f.w = im.naturalWidth; f.h = im.naturalHeight; f.ready = true; };
    im.onerror = () => { f.failed = true; };
    im.src = p.link.href;
    return f;
  }
  function fullTex(p) {
    const f = p && p.full;
    if (!f || !f.ready || !gl) return null;
    if (!f.tex) f.tex = textureFrom(f.im);
    return f.tex;
  }
  function keep(p) {                                     // only the picture in hand and its neighbours stay on the card
    const n = photos.length;
    for (const q of photos) {
      const d = Math.min((q.i - p.i + n) % n, (p.i - q.i + n) % n);
      if (d <= 1) { wantFull(q); wantRelief(q); }
      else if (q.full && q.full.tex && gl) { gl.deleteTexture(q.full.tex); q.full.tex = null; }
    }
  }
  function sheet(p) {                                    // where the whole picture lies in the viewer
    const f = p.full, shape = f && f.ready ? f.w / f.h : p.shape;
    const s = stage.getBoundingClientRect(), d = viewer.getBoundingClientRect(), bw = s.width, bh = s.height;
    if (!shape || bw < 2 || bh < 2) return null;
    const w = Math.min(bw, bh * shape), h = w / shape;
    return [s.left - d.left - viewer.clientLeft + viewer.scrollLeft + (bw - w) / 2, s.top - d.top - viewer.clientTop + viewer.scrollTop + (bh - h) / 2, w, h];
  }
  function lay(r) {                                      // put the working canvas there, exactly
    const k = Math.min(Math.max(devicePixelRatio || 1, 1.5), 3);
    const w = Math.max(2, Math.round(r[2] * k)), h = Math.max(2, Math.round(r[3] * k));
    if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
    const css = `left:${r[0].toFixed(3)}px;top:${r[1].toFixed(3)}px;width:${r[2].toFixed(3)}px;height:${r[3].toFixed(3)}px`;
    if (laid !== css) { glc.style.cssText = css; laid = css; }
    return [w, h];
  }
  function newPrint(p, wet) {
    const a = (Math.random() - 0.5) * 0.9, b = a + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.7);
    return { p, from: null, fromRect: null, rect: null, phase: 'wait', t0: performance.now() / 1000, wet, sim: null, simT: 0, acc: 0, seed: Math.random() * 100,
      dir: [Math.cos(a), Math.sin(a)], out: [Math.cos(b), Math.sin(b)], lit: 0, ex: 0, ey: 0, shown: false, ready: 1e9, still: 0 };
  }
  function openPrint(p) {
    if (!archiveOn || !gl || !p) return;
    for (const q of photos) { if (q.state === 2) { q.lit = 0; hide(q); } }
    view = newPrint(p, false);
    keep(p);
    viewer.classList.add('printing');
  }
  function stepPrint(a, b) {
    if (!archiveOn || !gl || !view || !b) return;
    const v = view, settled = v.phase === 'rest' || v.phase === 'hand';
    if (v.sim) v.sim.dispose();
    view = newPrint(b, true);
    view.fromRect = v.rect; view.rect = v.rect;
    if (settled && a && fullTex(a) && v.rect) { view.from = a; view.phase = 'bleach'; }
    keep(b);
    viewer.classList.add('printing');
  }
  function closePrint() {
    if (view && view.sim) view.sim.dispose();
    view = null;
    if (viewer) viewer.classList.remove('printing');
    if (glc) glc.classList.remove('on');
    for (const p of photos) { if (p.full && p.full.tex && gl) { gl.deleteTexture(p.full.tex); p.full.tex = null; } }
  }
  function dropPrint() {                                 // the big picture never came: let the page show what it has
    if (view && view.sim) view.sim.dispose();
    view = { p: view.p, phase: 'gone' };
    viewer.classList.remove('printing');
    glc.classList.remove('on');
  }
  function printFrame(now, dt) {
    const v = view, p = v.p;
    if (v.phase === 'gone') return;
    const to = sheet(p), tex = fullTex(p);
    let w, h;
    if (v.phase === 'bleach') {                          // the print in hand goes back under the bath and pales to a bare sheet
      const a = (now - v.t0) / BLEACH;
      [w, h] = lay(v.rect);
      print(w, h, fullTex(v.from), blank.done, [0, 0, 1, 1], BED, now, { P: 0.5, seed: v.seed, dry: 1 - smooth(a / 0.45), bleach: smooth((a - 0.12) / 0.88) });
      if (a >= 1) { v.phase = 'wait'; v.t0 = now; }
    } else if (v.phase === 'wait') {                     // a bare sheet, cut to the new picture, waiting for it
      if (!to) { if (now - v.t0 > 2.5 || (p.full && p.full.failed)) dropPrint(); return; }
      const m = v.fromRect ? smooth((now - v.t0) / 0.12) : 1;
      v.rect = v.fromRect ? to.map((x, i) => lerp(v.fromRect[i], x, m)) : to;
      [w, h] = lay(v.rect);
      print(w, h, blank.dry, v.wet ? blank.wet : blank.dry, [0, 0, 1, 1], BED, now, { P: 0.5, seed: v.seed, fade: v.wet ? 1 : smooth((now - v.t0) / 0.16) });
      if (m >= 1 && tex && (v.wet || now - v.t0 > 0.1)) { v.phase = 'develop'; v.t0 = now; v.sim = createBath(v.wet); v.simT = v.wet ? 1.25 : 0; v.acc = 0; }
      else if (now - v.t0 > 2.5 || (p.full && p.full.failed)) { dropPrint(); return; }
    } else if (v.phase === 'develop') {
      v.rect = to || v.rect;
      [w, h] = lay(v.rect);
      v.acc = Math.min(v.acc + dt * QUICK, 0.3);
      while (v.acc >= STEP && v.simT < DEV) { stir(v, tex, [0, 0, 1, 1], v.rect[2] / v.rect[3]); v.acc -= STEP; }
      const P = now - v.t0 > 3 ? 1 : clamp(v.simT / DEV, 0, 1);        // on a slow machine the picture is not kept waiting
      print(w, h, tex, v.sim.read.texture, [0, 0, 1, 1], BED, now, { P, seed: v.seed });
      if (P >= 1) { v.sim.dispose(); v.sim = null; v.phase = 'done'; v.t0 = now; }
    } else if (v.phase === 'done') {                     // the print is whole: the real picture takes over underneath
      v.rect = to || v.rect;
      [w, h] = lay(v.rect);
      print(w, h, tex, blank.done, [0, 0, 1, 1], BED, now, { P: 1, seed: v.seed });
      const there = stage.complete && stage.naturalWidth > 0 && stage.src === p.link.href;
      if (there || now - v.t0 > 3) { viewer.classList.remove('printing'); v.phase = 'rest'; v.t0 = now; v.ready = now; v.still = 0; }
    } else if (v.phase === 'rest') {                     // two frames for the picture underneath to be painted, then the canvas lets go
      if (++v.still > 2) { glc.classList.remove('on'); v.shown = false; v.phase = 'hand'; }
      return;
    } else {                                             // and from here on the picture has a depth, and the hand moves the eye
      const d = p.relief;
      if (!to || !tex || !d || !d.tex) return;
      v.rect = to;
      [w, h] = lay(to);
      const r = glc.getBoundingClientRect();
      let want = 0, tx = v.ex, ty = v.ey;
      if (hand.has && hand.lastMove > v.ready + 0.05 && now - hand.lastMove < 3.5 && r.width > 2) {
        const fx = (hand.x - r.left) / r.width, fy = (hand.y - r.top) / r.height;
        if (fx > -0.1 && fx < 1.1 && fy > -0.1 && fy < 1.1) { want = 1; tx = clamp(fx * 2 - 1, -1.2, 1.2); ty = clamp(fy * 2 - 1, -1.2, 1.2); }
      }
      if (!want && tiltAt > v.ready && now - tiltAt < 2) { want = 1; tx = hand.gyroX * 1.2; ty = hand.gyroY * 1.2; }
      v.lit += (want - v.lit) * (1 - Math.exp(-dt / (want > v.lit ? 0.25 : 0.6)));
      if (v.lit < 0.01 && !want) { v.lit = 0; if (v.shown) { glc.classList.remove('on'); v.shown = false; } return; }
      if (!v.shown) { v.ex = tx; v.ey = ty; }
      else if (want) { const k = 1 - Math.exp(-dt / 0.1); v.ex += (tx - v.ex) * k; v.ey += (ty - v.ey) * k; }
      look(w, h, tex, [0, 0, 1, 1], [0, 0, 1, 1], d.tex, [v.ex, v.ey], smooth(v.lit), 0.04);
    }
    if (!v.shown) { glc.classList.add('on'); v.shown = true; }
  }

  function photosFrame(now, dt) {
    if (!archiveOn || !gl) return;
    try {
      if (hand.gyro && Math.abs(hand.gyroX - tiltX) + Math.abs(hand.gyroY - tiltY) > 0.02) { tiltAt = now; tiltX = hand.gyroX; tiltY = hand.gyroY; }
      if (view) { printFrame(now, dt); return; }
      if (!inView) return;
      for (const p of photos) {
        if (p.state === 0) { if (p.due >= 0 && now >= p.due && p.tex) beginDevelop(p); }
        else if (p.state === 1) develop(p, now, dt);
        else if (fine || hand.gyro) depthOver(p, now, dt);
      }
    } catch (e) { giveUp(); }
  }

  /* ---------------------------------------------------------------- the line at the bottom: dust that writes, forgets, and remembers */
  const foot = document.getElementById('footnote-live');
  let footCtx = null, footPts = null, footN = 0, footW = 0, footH = 0, footDpr = 1, footText = null, footReady = false, footSeen = false;
  const LINE = 'OR BE FOR EVER FALL’N', LINE_B = 'LONG IS THE WAY AND HARD';
  function footSetup() {
    if (!foot) return;
    footCtx = foot.getContext('2d');
    if (!footCtx) return;
    footDpr = Math.min(devicePixelRatio || 1, 3);
    const cssW = Math.min(320, Math.max(220, Math.round(innerWidth * 0.6)));
    footW = cssW; footH = 60;
    foot.style.width = cssW + 'px'; foot.style.height = footH + 'px';
    foot.width = Math.round(cssW * footDpr); foot.height = Math.round(footH * footDpr);
    footN = isMobile ? 2000 : 3200;
    footPts = { x: new Float32Array(footN), y: new Float32Array(footN), px: new Float32Array(footN), py: new Float32Array(footN), vx: new Float32Array(footN), vy: new Float32Array(footN), tx: new Float32Array(footN), ty: new Float32Array(footN), ux: new Float32Array(footN), uy: new Float32Array(footN), w: new Float32Array(footN), ax: new Float32Array(footN), ay: new Float32Array(footN), az: new Float32Array(footN), d: new Float32Array(footN), k: new Float32Array(footN) };
    const P = footPts;
    for (let i = 0; i < footN; i++) {
      P.ax[i] = (Math.random() - 0.5) * 20; P.ay[i] = (Math.random() - 0.5) * 20; P.az[i] = 10 + Math.random() * 30;
      P.k[i] = 0.5 + Math.random();
    }
    const ready = document.fonts && document.fonts.load ? document.fonts.load('600 100px "Jost"') : Promise.resolve();
    ready.catch(() => {}).then(() => { footRaster(); footReady = true; });
  }
  function rasterLine(line, S, fontPx) {
    const off = document.createElement('canvas');
    const octx = off.getContext('2d');
    const font = `600 ${fontPx}px "Jost", Helvetica, Arial, sans-serif`;
    octx.font = font;
    const chars = Array.from(line);
    const track = 0.3 * fontPx;
    const widths = chars.map((c) => octx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
    off.width = Math.ceil(total) + S * 4; off.height = Math.ceil(fontPx * 1.4);
    octx.font = font; octx.fillStyle = '#fff'; octx.textBaseline = 'alphabetic';
    let x = S * 2; const baseline = Math.round(fontPx * 1.05);
    chars.forEach((c, i) => { octx.fillText(c, x, baseline); x += widths[i] + track; });
    const data = octx.getImageData(0, 0, off.width, off.height).data;
    const px = [];
    for (let yy = 0; yy < off.height; yy++) for (let xx = 0; xx < off.width; xx++) if (data[(yy * off.width + xx) * 4 + 3] > 110) px.push(xx, yy);
    return { px, n: px.length / 2, total, baseline };
  }
  function footRaster() {
    const S = 6, fontPx = 11.5 * S;
    const A = rasterLine(LINE, S, fontPx), B = rasterLine(LINE_B, S, fontPx);
    const scale = Math.min(1, (footW - 10) / (Math.max(A.total, B.total) / S));
    const P = footPts;
    const place = (R, X, Y) => {
      const x0 = (footW - R.total / S * scale) / 2, y0 = footH - 12 - (R.baseline / S) * scale;
      for (let i = 0; i < footN; i++) {
        const j = Math.floor(Math.random() * R.n);
        X[i] = x0 + (R.px[j * 2] + Math.random()) / S * scale;
        Y[i] = y0 + (R.px[j * 2 + 1] + Math.random()) / S * scale;
      }
      return { x0, w: R.total / S * scale };
    };
    const a = place(A, P.tx, P.ty);
    place(B, P.ux, P.uy);
    for (let i = 0; i < footN; i++) { P.x[i] = 0; P.y[i] = 0; P.w[i] = 0; P.d[i] = (P.tx[i] - a.x0) / Math.max(1, a.w); }
    footText = a;
  }
  let footPhaseT = 0, footMorph = 0, footAngle = 0, footMix = 0;
  function footFrame(now, dt) {
    if (!footCtx || !footReady || !footSeen) return;
    const P = footPts, ctx = footCtx;
    // the cycle: the line holds, lets go into the storm, and finds itself again
    footPhaseT += dt;
    const CYCLE = 21, HOLD = 6.5, DISSOLVE = 3.2, STORM = 8.3;
    const tc = footPhaseT % CYCLE;
    let m;
    if (tc < HOLD) m = 0; else if (tc < HOLD + DISSOLVE) m = (tc - HOLD) / DISSOLVE; else if (tc < HOLD + DISSOLVE + STORM) m = 1; else m = 1 - (tc - HOLD - DISSOLVE - STORM) / (CYCLE - HOLD - DISSOLVE - STORM);
    footMorph = m;
    footAngle += dt * 0.07;
    const ca = Math.cos(footAngle), sa = Math.sin(footAngle);
    const hx = hand.x, hy = hand.y;
    const fr = foot.getBoundingClientRect();
    const handIn = hand.has && hx > fr.left - 30 && hx < fr.right + 30 && hy > fr.top + 8 && hy < fr.bottom + 24;
    const kick = handIn && now - hand.lastMove < 0.2;
    const lx = hx - fr.left, ly = hy - fr.top;
    const sdt = Math.min(dt, 0.033);
    footMix = lerp(footMix, handIn ? 1 : 0, 1 - Math.exp(-dt / 0.35));
    const W = footW, H = footH;
    for (let i = 0; i < footN; i++) {
      // the storm, a weather that never repeats, seen edge on
      let X = P.ax[i], Y = P.ay[i], Z = P.az[i];
      const ddt = sdt * 0.3;
      const dX = 10 * (Y - X), dY = X * (28 - Z) - Y, dZ = X * Y - (8 / 3) * Z;
      X += dX * ddt; Y += dY * ddt; Z += dZ * ddt;
      P.ax[i] = X; P.ay[i] = Y; P.az[i] = Z;
      const rx = X * ca + Y * sa;
      const sx = (rx + 24) / 48 * W;
      const sy = H - 7 - ((Z - 2) / 46) * 34;
      // which line the grain writes: the hand turns one into the other, left to right
      const wi0 = clamp(footMix * 1.5 - P.d[i] * 0.5 - (P.k[i] - 0.5) * 0.15, 0, 1);
      const wi = wi0 * wi0 * (3 - 2 * wi0);
      const ltx = P.tx[i] + (P.ux[i] - P.tx[i]) * wi, lty = P.ty[i] + (P.uy[i] - P.ty[i]) * wi;
      // this grain's own moment to let go, left to right, with a little chance in it
      const mi = clamp((m * 1.5 - P.d[i] * 0.5 - (P.k[i] - 0.5) * 0.2) / 1.0, 0, 1);
      const e = mi * mi * (3 - 2 * mi);
      const gx = ltx + (sx - ltx) * e, gy = lty + (sy - lty) * e;
      // the grain sits where it belongs; a hand knocks it off, and a spring brings it back
      const k = 9 + 10 * P.k[i], damp = Math.exp(-sdt * 2.2);
      P.vx[i] = (P.vx[i] - P.x[i] * k * sdt) * damp;
      P.vy[i] = (P.vy[i] - P.y[i] * k * sdt) * damp;
      if (kick) {
        const px = gx + P.x[i], py = gy + P.y[i];
        const ddx = px - lx, ddy = py - ly, dd = ddx * ddx + ddy * ddy;
        if (dd < 900) { const f = (1 - dd / 900); P.vy[i] -= f * (120 + 140 * P.k[i]) * sdt * 8; P.vx[i] += ddx * f * sdt * 30; }
      }
      P.x[i] += P.vx[i] * sdt; P.y[i] += P.vy[i] * sdt;
      P.px[i] = gx + P.x[i]; P.py[i] = gy + P.y[i];
    }
    ctx.setTransform(footDpr, 0, 0, footDpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const size = 1.3 / footDpr;
    const a = footDpr >= 2 ? 0.3 : 0.22;
    ctx.fillStyle = `rgba(255, 250, 232, ${m > 0.02 ? a * 0.85 : a})`;
    for (let i = 0; i < footN; i++) ctx.fillRect(P.px[i], P.py[i], size, size);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------------------------------------------------------------- the loop and the watchers */
  function frame(now) {
    requestAnimationFrame(frame);
    const t = now / 1000;
    const dt = lastNow ? clamp(t - lastNow, 0.001, 0.05) : 0.016;
    lastNow = t;
    if (document.hidden) return;
    flipFrame(t);
    lifeFrame(t, dt);
    photosFrame(t, dt);
    footFrame(t, dt);
  }
  if (section && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { near = en.isIntersecting; if (near) startArchive(); }, { rootMargin: '150% 0px' }).observe(section);
    new IntersectionObserver(([en]) => { inView = en.isIntersecting; }, { threshold: 0 }).observe(section);
  } else if (section) { near = true; inView = true; startArchive(); }
  if (foot) {
    footSetup();
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { footSeen = en.isIntersecting; }, { threshold: 0 }).observe(foot);
    else footSeen = true;
  }
  window.addEventListener('resize', () => { flipRectsAt = -1; if (foot && footCtx) { footSetup(); } }, { passive: true });
  document.addEventListener('visibilitychange', () => { lastNow = 0; });
  requestAnimationFrame(frame);
})();
