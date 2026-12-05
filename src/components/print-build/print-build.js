/*
 * print-build.js — "Print a Benchy with your finger."
 * The 3D printing page's figure: the Benchy from my site, sliced into real
 * 0.2 mm layers (perimeters + infill), printed on a bed-slinger like my
 * Ender 3 V2. Drag up to print, down to un-print, sideways to turn it, fling
 * to keep it going. Tap a filament swatch mid-print for a colour change (M600).
 *
 * No dependencies. Canvas 2D. One call:
 *   const pb = mountPrintBuild(el, { src: 'benchy-layers.json' });   // or { data }
 *   pb.play(); pb.pause(); pb.setLayer(120); pb.setFilament('#a6e22e'); pb.destroy();
 *
 * Layer data comes from slice_benchy.py (trimesh + shapely), not from a real
 * slicer, so paths are close to, not identical to, what Cura/Orca would make.
 */

const CSS = `
.pb{--_bg:var(--pb-bg,var(--bg2,#1e1f1c));--_ink:var(--pb-ink,var(--ink,#f8f8f2));--_dim:var(--pb-dim,var(--dim,#a8a89c));
--_line:var(--pb-line,var(--line,#3e3d32));--_pink:var(--pb-pink,var(--pink,#f92672));--_green:var(--pb-green,var(--green,#a6e22e));
--_orange:var(--pb-orange,var(--orange,#fd971f));--_cyan:var(--pb-cyan,var(--cyan,#66d9ef));--_purple:var(--pb-purple,var(--purple,#ae81ff));
--_yellow:var(--pb-yellow,var(--yellow,#e6db74));
color:var(--_ink);font-family:"IBM Plex Sans",system-ui,sans-serif;display:grid;gap:10px}
.pb *{box-sizing:border-box}
.pb-stage{position:relative;border:1px solid var(--_line);border-radius:8px;overflow:hidden;background:var(--_bg)}
.pb-cv{display:block;width:100%;touch-action:none;cursor:grab;outline:none}
.pb-cv:active{cursor:grabbing}
.pb-cv:focus-visible{box-shadow:inset 0 0 0 2px var(--_cyan)}
.pb-hud{position:absolute;left:12px;top:10px;pointer-events:none;font:500 12.5px/1.5 "IBM Plex Mono",monospace;color:var(--_dim)}
.pb-hud b{color:var(--_ink);font-weight:500}
.pb-note{position:absolute;right:12px;top:10px;max-width:min(300px,52%);pointer-events:none;font-size:14px;line-height:1.45;
color:var(--_ink);background:color-mix(in srgb,var(--_bg) 88%,transparent);border:1px dashed var(--_purple);border-radius:6px;
padding:8px 11px;opacity:0;transform:translateY(-4px);transition:opacity .3s,transform .3s}
.pb-note.on{opacity:1;transform:none}
.pb-note b{display:block;font:500 12px "IBM Plex Mono",monospace;color:var(--_purple);margin-bottom:2px}
.pb-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);pointer-events:none;white-space:nowrap;
font:500 13px/1.4 "IBM Plex Mono",monospace;color:var(--_dim);background:color-mix(in srgb,var(--_bg) 85%,transparent);
padding:7px 12px;border-radius:6px;border:1px dashed var(--_line);transition:opacity .4s}
.pb-hint b{color:var(--_orange);font-weight:500}
.pb-hint.gone{opacity:0}
.pb-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pb-btn{font:500 14px/1 "IBM Plex Mono",monospace;color:var(--_ink);background:var(--_bg);border:1px solid var(--_line);border-radius:6px;
padding:10px 12px;min-height:44px;cursor:pointer;display:inline-flex;gap:8px;align-items:center;touch-action:manipulation}
.pb-btn:hover{border-color:var(--_dim)}
.pb-btn:focus-visible,.pb-sw:focus-visible{outline:2px solid var(--_cyan);outline-offset:2px}
.pb-btn[aria-pressed=true]{border-color:var(--_green);color:var(--_green)}
.pb-sws{display:inline-flex;gap:6px;align-items:center;font:13px "IBM Plex Mono",monospace;color:var(--_dim);margin-left:auto}
.pb-sw{width:30px;height:30px;border-radius:50%;border:2px solid var(--_line);cursor:pointer;padding:0;touch-action:manipulation}
.pb-sw[aria-pressed=true]{border-color:var(--_ink);box-shadow:0 0 0 2px var(--_bg) inset}
.pb-cap{margin:0;font-size:14px;color:var(--_dim);max-width:70ch}
.pb-cap b{color:var(--_ink);font-weight:600}
.pb-log{font:12.5px "IBM Plex Mono",monospace;color:var(--_dim);min-height:1.5em}
.pb-log span{color:var(--_yellow)}
@media (max-width:640px){.pb-sws{margin-left:0;width:100%}.pb-btn{font-size:13px;padding:8px 10px}.pb-note{position:static;max-width:none;opacity:1;transform:none;border-width:1px 0 0;border-style:dashed;border-radius:0;min-height:5.6em;font-size:13.5px}.pb-note:not(.on) b{color:var(--_dim)}}
`;

const PRINT_SPEED = 60;             // mm/s, rough average for time estimates
const LINE_W = 0.45, FIL_R = 0.875; // extrusion width, 1.75 mm filament radius
const SHADE = [0.34, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1];

const NOTES = [
  [0, 2, 'layer 1', 'The one that matters. A bad first layer ruins everything above it, which is why I added a Klicky probe, a bed mesh and a second Z motor.'],
  [3, 30, 'hull', 'The hull leans outward: every layer hangs a little past the one below. Overhangs like this are what cooling fans are for.'],
  [42, 56, 'deck', 'Solid layers close over the sparse infill to make the deck. Inside, the boat is mostly air.'],
  [178, 190, 'roof', 'The cabin roof is printed over thin air. The plastic has to stretch across and cool before it sags.'],
  [200, 236, 'chimney', 'Tiny layers now. Each one prints in a second or two, so the last one is barely cool when the next arrives.'],
  [239, 240, 'done', 'Done. 48 mm, 240 layers. The printer exists to print for other projects; this one is the hello-world.'],
];

let cssDone = false;
function injectCss() {
  if (cssDone) return;
  const s = document.createElement('style'); s.dataset.printBuild = ''; s.textContent = CSS;
  document.head.appendChild(s); cssDone = true;
}
function hexRgb(h) {
  h = h.trim();
  if (h.startsWith('rgb')) return h.match(/[\d.]+/g).slice(0, 3).map(Number);
  h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- data ----------
function prepare(raw) {
  const q = raw.q, lh = raw.lh;
  const toPts = (flat) => { const a = new Float32Array(flat.length); for (let i = 0; i < flat.length; i++) a[i] = flat[i] / q; return a; };
  const layers = raw.layers.map((L, i) => {
    const moves = [];
    const addPoly = (flat, kind) => {
      const p = toPts(flat); const n = p.length / 2; if (n < 2) return;
      const cum = new Float32Array(n); let t = 0;
      for (let j = 1; j < n; j++) { t += Math.hypot(p[2 * j] - p[2 * j - 2], p[2 * j + 1] - p[2 * j - 1]); cum[j] = t; }
      moves.push({ p, cum, len: t, kind });
    };
    for (const r of L.n) addPoly(r, 'n');
    for (const r of L.o) addPoly(r, 'o');
    for (let j = 0; j + 3 < L.f.length; j += 4) addPoly(L.f.slice(j, j + 4), 'f');
    let total = 0; for (const m of moves) { m.start = total; total += m.len; }
    return { z: (i + 1) * lh, moves, len: total || 1e-6 };
  });
  let sum = 0; const cum = layers.map((l) => (sum += l.len));
  return { lh, layers, cumLen: cum, totalLen: sum, size: raw.size };
}

export function mountPrintBuild(el, opts = {}) {
  injectCss();
  const reduce = opts.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.innerHTML = `
  <div class="pb">
    <div class="pb-stage">
      <canvas class="pb-cv" tabindex="0" role="img" aria-label="A 3D printer printing a toy boat layer by layer. Drag up to print, down to un-print, sideways to turn it. Arrow keys work too."></canvas>
      <div class="pb-hud" aria-live="off">loading layers…</div>
      <div class="pb-note" aria-live="polite"></div>
      <div class="pb-hint"><b>drag up</b> to print · <b>sideways</b> to turn</div>
    </div>
    <div class="pb-ctl">
      <button class="pb-btn" data-act="play" aria-pressed="false">▶ Print</button>
      <button class="pb-btn" data-act="speed" title="Playback speed">10×</button>
      <button class="pb-btn" data-act="reset">Clear bed</button>
      <span class="pb-sws" role="group" aria-label="Filament colour (changes from the current layer up)">filament</span>
    </div>
    <div class="pb-log" aria-live="polite"></div>
    ${opts.caption !== false ? `<p class="pb-cap"><b>What you're seeing.</b> My site's Benchy, sliced into 240 layers of 0.2 mm: two walls, then a criss-cross of infill, alternating direction each layer. On my Ender 3 V2 the nozzle only moves left and right and the whole bed slides back and forth under it, so here the bed does too. Swap filament mid-print and the colour changes from that layer up, like an M600. Paths come from my own quick slicing script, not a real slicer. <a href="https://www.thingiverse.com/thing:763622" style="color:inherit">3DBenchy</a> by Creative Tools, CC BY-ND.</p>` : ''}
  </div>`;
  const $ = (q) => el.querySelector(q);
  const cv = $('.pb-cv'), ctx = cv.getContext('2d'), hud = $('.pb-hud'), note = $('.pb-note'), hint = $('.pb-hint'), logEl = $('.pb-log');
  const bPlay = $('[data-act=play]'), bSpeed = $('[data-act=speed]'), bReset = $('[data-act=reset]'), sws = $('.pb-sws');
  const cache = document.createElement('canvas'), cctx = cache.getContext('2d');

  const col = {};
  function readColors() {
    const cs = getComputedStyle($('.pb'));
    for (const k of ['bg', 'ink', 'dim', 'line', 'pink', 'green', 'orange', 'cyan', 'purple', 'yellow']) col[k] = cs.getPropertyValue('--_' + k).trim() || '#888';
  }
  readColors();
  const FILAMENTS = opts.filaments || [col.orange, col.pink, col.green, col.cyan, col.purple, col.yellow, col.ink];
  FILAMENTS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'pb-sw'; b.style.background = c; b.setAttribute('aria-pressed', String(i === 0));
    b.setAttribute('aria-label', `Filament ${i + 1}`); b.onclick = () => setFilament(c, true);
    sws.appendChild(b);
  });

  // ---------- state ----------
  let D = null;
  const st = {
    P: 0, committed: 0, yaw: -0.62, pitch: 0.6, bed: 0, bedV: 0,
    stops: [{ from: 0, c: FILAMENTS[0] }], palettes: new Map(),
    drag: null, vel: 0, playing: false, speedI: 1, dirty: true, decimated: false, settleT: 0,
    raf: 0, lastT: 0, visible: true, noteKey: null, hinted: false,
  };
  const SPEEDS = [1, 10, 100];

  // ---------- geometry / projection ----------
  let W = 0, H = 0, DPR = 1, K = 1, CX = 0, CY = 0, cs = 1, sn = 0, cp = 1, sp = 0;
  function setView() {
    cs = Math.cos(st.yaw); sn = Math.sin(st.yaw); cp = Math.cos(st.pitch); sp = Math.sin(st.pitch);
  }
  // world mm (x right, y depth, z up) -> screen px
  const PX = (x, y) => CX + (x * cs - y * sn) * K;
  const PY = (x, y, z) => CY + ((x * sn + y * cs) * sp - z * cp) * K;

  function resize() {
    const w = cv.clientWidth; if (!w) return;
    const h = Math.round(clamp(w * 0.62, 340, Math.min(innerHeight * 0.75, 640)));
    DPR = Math.min(devicePixelRatio || 1, 2); W = w; H = h;
    cv.style.height = h + 'px';
    cv.width = cache.width = Math.round(w * DPR); cv.height = cache.height = Math.round(h * DPR);
    // fit frame (±60 x, ±32 y, 0..80 z) at any yaw
    const r = Math.hypot(48, 30);
    K = Math.min(w / (2 * r + 6), h / (76 * Math.cos(0.6) + 2 * r * Math.sin(0.6) + 4));
    CX = w / 2; CY = h - (r * Math.sin(0.6) + 3) * K;
    st.dirty = true; frame();
  }

  // ---------- colours ----------
  function colorAt(i) { let c = st.stops[0].c; for (const s of st.stops) if (s.from <= i) c = s.c; return c; }
  function palette(c) {
    let p = st.palettes.get(c); if (p) return p;
    const [r, g, b] = hexRgb(c);
    p = SHADE.map((f) => `rgb(${clamp(r * f, 0, 255) | 0},${clamp(g * f, 0, 255) | 0},${clamp(b * f, 0, 255) | 0})`);
    p.infill = `rgb(${r * 0.62 | 0},${g * 0.62 | 0},${b * 0.62 | 0})`;
    st.palettes.set(c, p); return p;
  }

  // ---------- drawing one layer (whole or up to a length) ----------
  const buckets = Array.from({ length: 8 }, () => []);
  function drawLayer(c, i, upto = Infinity, wMul = 1, withInfill = true) {
    const L = D.layers[i]; if (!L) return null;
    const z = L.z, pal = palette(colorAt(i)), by = st.bed;
    const lw = Math.max(1.1, D.lh * K * cp * 1.35) * wMul;
    const vx = sn, vy = cs, lx = -0.55 * cs + 0.8 * sn, ly = 0.55 * sn + 0.8 * cs; // view + light dirs (world)
    for (const b of buckets) b.length = 0;
    const inf = [];
    let end = null;
    for (const m of L.moves) {
      if (m.start >= upto) break;
      const p = m.p, n = p.length / 2, lim = upto - m.start;
      if (m.kind === 'f') {
        if (!withInfill) continue;
        let x2 = p[2], y2 = p[3];
        if (lim < m.len) { const t = lim / m.len; x2 = p[0] + (p[2] - p[0]) * t; y2 = p[1] + (p[3] - p[1]) * t; end = [x2, y2]; }
        inf.push(PX(p[0], p[1] + by), PY(p[0], p[1] + by, z), PX(x2, y2 + by), PY(x2, y2 + by, z));
        continue;
      }
      for (let j = 1; j < n; j++) {
        let x1 = p[2 * j - 2], y1 = p[2 * j - 1], x2 = p[2 * j], y2 = p[2 * j + 1];
        if (m.cum[j] > lim) {
          const seg = m.cum[j] - m.cum[j - 1], t = seg ? (lim - m.cum[j - 1]) / seg : 0;
          x2 = x1 + (x2 - x1) * t; y2 = y1 + (y2 - y1) * t; end = [x2, y2];
        }
        const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
        const nx = dy / d, ny = -dx / d; // outward (rings are CCW outside, CW holes)
        const back = nx * vx + ny * vy < -0.05;
        const lit = back ? 0 : 1 + Math.min(6, Math.floor(clamp(nx * lx + ny * ly, 0, 1) * 7));
        buckets[lit].push(PX(x1, y1 + by), PY(x1, y1 + by, z), PX(x2, y2 + by), PY(x2, y2 + by, z));
        if (end) break;
      }
      if (end) break;
    }
    c.lineCap = 'round';
    if (inf.length) {
      c.strokeStyle = pal.infill; c.lineWidth = lw * 0.8; c.beginPath();
      for (let k = 0; k < inf.length; k += 4) { c.moveTo(inf[k], inf[k + 1]); c.lineTo(inf[k + 2], inf[k + 3]); }
      c.stroke();
    }
    c.lineWidth = lw;
    for (let b = 0; b < 8; b++) {
      const a = buckets[b]; if (!a.length) continue;
      c.strokeStyle = pal[b]; c.beginPath();
      for (let k = 0; k < a.length; k += 4) { c.moveTo(a[k], a[k + 1]); c.lineTo(a[k + 2], a[k + 3]); }
      c.stroke();
    }
    return end;
  }

  // nozzle position (model coords) at a given progress
  function nozzleAt(P) {
    const i = Math.min(D.layers.length - 1, Math.floor(P)), L = D.layers[i];
    const want = (P - i) * L.len;
    for (const m of L.moves) {
      if (m.start + m.len < want) continue;
      const lim = want - m.start, p = m.p;
      let lo = 0, hi = m.cum.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (m.cum[mid] < lim) lo = mid; else hi = mid; }
      const seg = m.cum[hi] - m.cum[lo], t = seg ? clamp((lim - m.cum[lo]) / seg, 0, 1) : 0;
      return { x: p[2 * lo] + (p[2 * hi] - p[2 * lo]) * t, y: p[2 * lo + 1] + (p[2 * hi + 1] - p[2 * lo + 1]) * t, z: L.z, on: true };
    }
    const m = L.moves[L.moves.length - 1];
    return m ? { x: m.p[m.p.length - 2], y: m.p[m.p.length - 1], z: L.z, on: false } : { x: 0, y: 0, z: L.z, on: false };
  }

  // ---------- cache of finished layers (drawn at bed offset 0, shifted at blit) ----------
  function rebuild(decimate) {
    const saved = st.bed; st.bed = 0;
    cctx.setTransform(DPR, 0, 0, DPR, 0, 0); cctx.clearRect(0, 0, W, H);
    const n = Math.min(Math.floor(st.P), D.layers.length);
    const step = decimate ? 3 : 1;
    for (let i = 0; i < n; i += step) {
      const top = i >= n - 4 || isTop(i);
      drawLayer(cctx, i, Infinity, step === 1 ? 1 : 2.4, !decimate || top);
    }
    st.bed = saved; st.committed = n; st.decimated = decimate; st.dirty = false;
  }
  const topCache = new Map();
  function isTop(i) { // layer with a visible top surface (next layer much smaller)
    if (topCache.has(i)) return topCache.get(i);
    const a = D.layers[i], b = D.layers[i + 1]; const v = !b || b.len < a.len * 0.75; topCache.set(i, v); return v;
  }
  function commitUpTo(n) {
    const saved = st.bed; st.bed = 0;
    cctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (let i = st.committed; i < n; i++) drawLayer(cctx, i);
    st.bed = saved; st.committed = n;
  }

  // ---------- frame ----------
  function frame() {
    if (!W) return;
    const c = ctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.fillStyle = col.bg; c.fillRect(0, 0, W, H);
    if (!D) return;
    setView();
    const n = Math.min(Math.floor(st.P), D.layers.length);
    if (st.dirty || n < st.committed) rebuild(!!st.drag || Math.abs(st.vel) > 0.5);
    else if (n > st.committed) commitUpTo(n);

    const nz = st.P >= D.layers.length ? { ...nozzleAt(D.layers.length - 0.0001), on: false } : nozzleAt(st.P);
    const by = st.bed;
    // frame uprights (fixed), behind
    const fz = 78;
    c.lineCap = 'butt';
    const upright = (x) => { c.strokeStyle = '#3a3b35'; c.lineWidth = Math.max(4, 6 * K); c.beginPath(); c.moveTo(PX(x, 0), PY(x, 0, -4)); c.lineTo(PX(x, 0), PY(x, 0, fz)); c.stroke(); };
    // bed plate
    const bx = 44, byy = 28;
    const corner = (x, y) => [PX(x, y + by), PY(x, y + by, 0)];
    c.beginPath(); [[-bx, -byy], [bx, -byy], [bx, byy], [-bx, byy]].forEach(([x, y], k) => { const [X, Y] = corner(x, y); k ? c.lineTo(X, Y) : c.moveTo(X, Y); });
    c.closePath(); c.fillStyle = '#2b2c27'; c.fill(); c.strokeStyle = col.line; c.lineWidth = 1; c.stroke();
    // bed edge thickness
    c.beginPath(); for (const [x, y] of [[-bx, byy], [bx, byy]]) { const [X, Y] = corner(x, y); c.moveTo(X, Y); c.lineTo(X, Y + 3 * K); } c.stroke();
    c.strokeStyle = col.line; c.globalAlpha = .6; c.beginPath();
    for (let x = -40; x <= 40; x += 10) { const a = corner(x, -byy), b = corner(x, byy); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    for (let y = -20; y <= 20; y += 10) { const a = corner(-bx, y), b = corner(bx, y); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    c.stroke(); c.globalAlpha = 1;
    upright(-50);
    // finished layers, shifted with the bed
    const ox = -by * sn * K, oy = by * cs * sp * K;
    c.drawImage(cache, 0, 0, cache.width, cache.height, ox, oy, W, H);
    // the layer in progress
    if (st.P < D.layers.length) {
      const i = Math.floor(st.P); drawLayer(c, i, (st.P - i) * D.layers[i].len);
    }
    upright(50);
    // gantry + head (nozzle sits over the model point)
    const hx = nz.x, hy = nz.y + by, hz = nz.z, gz = hz + 22;
    c.strokeStyle = '#4a4b43'; c.lineWidth = Math.max(5, 7 * K);
    c.beginPath(); c.moveTo(PX(-50, hy), PY(-50, hy, gz)); c.lineTo(PX(50, hy), PY(50, hy, gz)); c.stroke();
    // carriage + hotend block (a real box: top and the two faces we can see)
    c.globalAlpha = .88; drawBox(c, hx - 5, hx + 5, hy - 7, hy + 2, hz + 5, gz + 4, ['#3d3e37', '#30312b', '#26271f'], col.pink);
    // part-cooling fan on the front face
    c.globalAlpha = 1; const fyF = cs > 0 ? hy + 2 : hy - 7;
    c.beginPath(); c.ellipse(PX(hx, fyF), PY(hx, fyF, (gz + hz) / 2 + 3), 3 * K * Math.abs(cs) + 0.5, 3 * K * cp, 0, 0, Math.PI * 2);
    c.strokeStyle = col.dim; c.lineWidth = 1; c.stroke();
    // nozzle
    const nx0 = PX(hx, hy), ny0 = PY(hx, hy, hz);
    c.beginPath(); c.moveTo(nx0 - 2.4 * K, ny0 - 6 * K * cp); c.lineTo(nx0 + 2.4 * K, ny0 - 6 * K * cp); c.lineTo(nx0, ny0); c.closePath();
    c.fillStyle = '#c9a227'; c.fill();
    if (nz.on && (st.playing || st.drag || Math.abs(st.vel) > 0.05)) {
      c.beginPath(); c.arc(nx0, ny0, 2.2 * K + 1, 0, Math.PI * 2); c.fillStyle = col.orange; c.globalAlpha = .55; c.fill(); c.globalAlpha = 1;
    }
    hudUpdate();
  }

  // axis-aligned box, painter-style: top + the x and y faces facing the camera
  function drawBox(c, x0, x1, y0, y1, z0, z1, fills, edge) {
    const P = (x, y, z) => [PX(x, y), PY(x, y, z)];
    const face = (pts, f) => { c.beginPath(); pts.forEach(([x, y, z], k) => { const [X, Y] = P(x, y, z); k ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fillStyle = f; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = 1.2; c.stroke(); } };
    const yf = cs > 0 ? y1 : y0, xf = sn > 0 ? x1 : x0;
    face([[x0, yf, z0], [x1, yf, z0], [x1, yf, z1], [x0, yf, z1]], fills[1]);
    face([[xf, y0, z0], [xf, y1, z0], [xf, y1, z1], [xf, y0, z1]], fills[2]);
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], fills[0]);
  }

  function fmtTime(s) { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(Math.floor(s % 60)).padStart(2, '0')}s`; }
  function hudUpdate() {
    const n = D.layers.length, i = Math.min(n, Math.floor(st.P));
    const done = (i ? D.cumLen[i - 1] : 0) + (i < n ? (st.P - i) * D.layers[i].len : 0);
    const fil = done * LINE_W * D.lh / (Math.PI * FIL_R * FIL_R) / 1000;
    hud.innerHTML = `layer <b>${Math.min(n, i + 1)}</b> / ${n} · z <b>${(Math.min(st.P, n) * D.lh).toFixed(1)}</b> mm<br>` +
      `filament <b>${fil.toFixed(2)}</b> m · <b>${fmtTime(done / PRINT_SPEED)}</b> of ~${fmtTime(D.totalLen / PRINT_SPEED)}`;
    const L = Math.min(st.P, n - 0.001);
    const hit = NOTES.find(([a, b]) => L >= a && L < b);
    const key = hit ? hit[2] : null;
    if (key !== st.noteKey) {
      st.noteKey = key;
      if (hit) { note.innerHTML = `<b>// ${hit[2]}</b>${hit[3]}`; note.classList.add('on'); }
      else { note.innerHTML = '<b>// tip</b>Drag slowly to watch the nozzle trace each wall, then fling it.'; note.classList.remove('on'); }
    }
  }

  // ---------- motion ----------
  function addLen(mm) { // advance by path length (can cross layers)
    let left = mm;
    while (left > 0 && st.P < D.layers.length) {
      const i = Math.floor(st.P), L = D.layers[i], rem = (1 - (st.P - i)) * L.len;
      if (left >= rem) { st.P = i + 1; left -= rem; } else { st.P += left / L.len; left = 0; }
    }
  }
  function loop(t) {
    st.raf = 0;
    const dt = Math.min(0.05, st.lastT ? (t - st.lastT) / 1000 : 1 / 60); st.lastT = t;
    if (D) {
      if (st.playing) {
        addLen(PRINT_SPEED * SPEEDS[st.speedI] * dt);
        if (st.P >= D.layers.length) { st.P = D.layers.length; setPlaying(false); }
      } else if (!st.drag && Math.abs(st.vel) > 0.05) {
        st.P = clamp(st.P + st.vel * dt, 0, D.layers.length);
        st.vel *= Math.exp(-dt * 2.2);
        if (st.P <= 0 || st.P >= D.layers.length) st.vel = 0;
      } else if (!st.drag) st.vel = 0;
      // the bed chases the nozzle's Y (it's a bed-slinger)
      const target = st.P >= D.layers.length ? 0 : -nozzleAt(st.P).y;
      if (reduce) st.bed = 0;
      else { const w = 40; const a = w * w * (target - st.bed) - 2 * w * st.bedV; st.bedV += a * dt; st.bed += st.bedV * dt; }
      if (st.decimated && !st.drag && Math.abs(st.vel) < 0.5) { st.settleT += dt; if (st.settleT > 0.12) { st.dirty = true; st.settleT = 0; } }
      frame();
    }
    if (st.visible && (st.playing || st.drag || Math.abs(st.vel) > 0.05 || Math.abs(st.bedV) > 0.05 || st.decimated || st.dirty)) st.raf = requestAnimationFrame(loop);
    else st.lastT = 0;
  }
  function wake() { if (!st.raf && st.visible) st.raf = requestAnimationFrame(loop); }

  function setPlaying(on) {
    st.playing = !!on && !!D;
    if (st.playing && st.P >= D.layers.length) { st.P = 0; st.dirty = true; }
    bPlay.setAttribute('aria-pressed', String(st.playing));
    bPlay.textContent = st.playing ? '❚❚ Pause' : '▶ Print';
    if (st.playing) { st.vel = 0; hideHint(); wake(); }
  }
  function setFilament(c, logIt) {
    const i = Math.floor(st.P);
    st.stops = st.stops.filter((s) => s.from < i);
    if (!st.stops.length || st.stops[st.stops.length - 1].c !== c) st.stops.push({ from: i, c });
    [...sws.querySelectorAll('.pb-sw')].forEach((b) => b.setAttribute('aria-pressed', String(b.style.background === c || hexRgb(getComputedStyle(b).backgroundColor).join() === hexRgb(c).join())));
    if (logIt && D) logEl.innerHTML = i === 0 ? 'new spool loaded' : `<span>M600</span> filament change at layer ${i + 1}, z ${(i * D.lh).toFixed(1)} mm`;
    st.dirty = st.dirty || i < st.committed; frame(); wake();
  }
  function setLayer(n) { if (!D) return; st.P = clamp(n, 0, D.layers.length); st.vel = 0; frame(); wake(); }
  function hideHint() { if (!st.hinted) { st.hinted = true; hint.classList.add('gone'); } }

  // ---------- input ----------
  cv.addEventListener('pointerdown', (e) => {
    if (!D) return;
    cv.setPointerCapture?.(e.pointerId);
    st.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: null, t: performance.now(), lastY: e.clientY, v: 0 };
    st.vel = 0; if (st.playing) setPlaying(false);
    hideHint(); wake();
  });
  cv.addEventListener('pointermove', (e) => {
    const d = st.drag; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.mode && Math.hypot(dx, dy) > 6) d.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'turn' : 'print';
    if (d.mode === 'turn') { st.yaw += (dx - (d.px || 0)) * 0.008; d.px = dx; st.dirty = true; }
    else if (d.mode === 'print') {
      const now = performance.now(), ddy = e.clientY - d.lastY, sdt = Math.max(1, now - d.t) / 1000;
      const speed = Math.abs(ddy) / sdt; // px/s
      const rate = 0.05 + Math.min(1.4, speed / 900); // layers per px: slow = trace the path, fast = skim layers
      const dP = -ddy * rate;
      st.P = clamp(st.P + dP, 0, D.layers.length);
      d.v = d.v * 0.6 + (dP / sdt) * 0.4; d.t = now; d.lastY = e.clientY;
    }
  });
  const up = (e) => {
    const d = st.drag; if (!d || d.id !== e.pointerId) return;
    st.drag = null;
    if (d.mode === 'print' && performance.now() - d.t < 80 && !reduce) st.vel = clamp(d.v, -120, 120);
    if (d.mode === 'turn') st.dirty = true;
    wake();
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('keydown', (e) => {
    if (!D) return;
    const k = e.key; let used = true;
    if (k === 'ArrowUp') setLayer(Math.floor(st.P) + 1);
    else if (k === 'ArrowDown') setLayer(Math.ceil(st.P) - 1);
    else if (k === 'PageUp') setLayer(Math.floor(st.P) + 10);
    else if (k === 'PageDown') setLayer(Math.ceil(st.P) - 10);
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { st.yaw += k === 'ArrowLeft' ? -0.15 : 0.15; st.dirty = true; frame(); }
    else if (k === ' ' || k === 'Enter') setPlaying(!st.playing);
    else used = false;
    if (used) { hideHint(); e.preventDefault(); }
  });
  bPlay.onclick = () => setPlaying(!st.playing);
  bSpeed.onclick = () => { st.speedI = (st.speedI + 1) % SPEEDS.length; bSpeed.textContent = SPEEDS[st.speedI] === 1 ? 'real speed' : SPEEDS[st.speedI] + '×'; };
  bReset.onclick = () => { setPlaying(false); st.P = 0; st.vel = 0; st.stops = [{ from: 0, c: st.stops[st.stops.length - 1].c }]; logEl.textContent = ''; st.dirty = true; frame(); wake(); };

  // ---------- lifecycle ----------
  const ro = new ResizeObserver(() => resize()); ro.observe(cv);
  const io = new IntersectionObserver(([en]) => { st.visible = en.isIntersecting; if (st.visible) wake(); }); io.observe(cv);
  const load = opts.data ? Promise.resolve(opts.data) : fetch(opts.src || 'benchy-layers.json').then((r) => r.json());
  load.then((raw) => {
    D = prepare(raw);
    st.P = opts.startLayer ?? 46.4; // open mid-print: hull done, deck closing
    st.bed = -nozzleAt(st.P).y; st.dirty = true;
    resize(); frame();
  }).catch((err) => { hud.textContent = 'could not load the layers'; console.error(err); });
  document.fonts?.ready.then(() => frame());

  return {
    play: () => setPlaying(true), pause: () => setPlaying(false), setLayer, setFilament: (c) => setFilament(c, true),
    get layer() { return st.P; },
    destroy() { cancelAnimationFrame(st.raf); ro.disconnect(); io.disconnect(); el.innerHTML = ''; },
  };
}

export default mountPrintBuild;
