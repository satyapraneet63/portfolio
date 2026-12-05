/* front-door.js : a touchable cellular automaton.  v2.1 (5 Dec 2026, refine mockup)
 * v2.1 adds: opts.poison (elements whose words or glyphs kill cells), door.refreshPoison(),
 *           opts.poisonMode 'glyphs' | 'words', door.setPoisonMode(), door.setPace(0..1).
 * Grown from Made of Life (Satya, Coding for Robotics, Nov 2026):
 *   https://github.com/satyapraneet63/C4R-Made-of-Life
 * Same Generations B/S/C logic and rule presets. Made of Life switched between
 * two moods (CALM/WILD) with a Schmitt trigger. Here the mood is a continuous
 * FIELD over the grid: every patch has its own mood (0 settled .. 1 wild),
 * raised and lowered by touch, and each cell picks its rule from a six-rung
 * ladder by that number, dithering between neighbouring rungs.
 *
 * Touch is read quantitatively (speed, pressure or contact size, dwell, jabs,
 * back-and-forth strokes, how many hands) and turned into a qualitative
 * reading. Nothing is recorded or sent.
 *
 * Self-contained module, no dependencies:
 *   import { mountFrontDoor } from './front-door.js';
 *   const door = mountFrontDoor(element, { cellMin: 1.5, cellMax: 3, onRead(r) {...} });
 * The element sets the size; the canvas fills it edge to edge.
 *   door.pause(); door.resume(); door.reset(); door.setMotion('reduced'); door.destroy();
 *
 * Reading passed to onRead (~10x a second). v1 fields unchanged:
 *   kind      resting | listening | stroking | holding | swiping | poked | agitated
 *   mood, agitation, temper, speed, pressure, dwell, jabs, touches
 * v2 adds:
 *   detail    kind, or a finer word: hovering | petting | cradling
 *   note      a few words for detail, e.g. 'being petted'
 *   state     the rung under the touch (or where it last was; the whole world when idle), e.g. 'curious'
 *   rule      that rung's rule name, e.g. 'HighLife'
 *   rung      its index, 0..5
 *   local     the mood that state is read from, 0..1 (use it for a marker; mood is the whole-world mean)
 *   intent    -1 soothing .. +1 agitating, smoothed
 *   quality   0 full detail .. 3 most coarsened (adaptive performance)
 *   reduced   true when running in reduced-motion mode
 *   guarded   true while the flash guard is slowing things down
 */

// Rule ladder, settled -> wild. Generations B/S/C notation, as in Made of Life's ca.py.
const LADDER = [
  { name: 'Stains',        word: 'settled',  born: [3, 6, 7, 8], survive: [2, 3, 5, 6, 7, 8], C: 2 },
  { name: 'Conway',        word: 'calm',     born: [3],          survive: [2, 3],             C: 2 },
  { name: 'HighLife',      word: 'curious',  born: [3, 6],       survive: [2, 3],             C: 2 },
  { name: 'Star Wars',     word: 'alert',    born: [2],          survive: [3, 4, 5],          C: 4 },
  { name: "Brian's Brain", word: 'restless', born: [2],          survive: [],                 C: 3 },
  { name: 'Spirals',       word: 'wild',     born: [2, 3, 4],    survive: [2],                C: 5 },
];
const MAXC = 5;

// Monokai colour ramp for living cells, one colour per rung.
const RAMP = ['#E6DB74', '#A6E22E', '#66D9EF', '#AE81FF', '#F92672', '#FD971F'];
const BG_CALM = '#1d1e1a', BG_WILD = '#3d1534';
const INK = 0xfff2f8f8;   // #f8f8f2 packed ABGR, for the keyboard cursor

const NOTES = {
  resting: 'nobody here', listening: 'waiting', hovering: 'a light presence',
  stroking: 'gentle', petting: 'being petted', holding: 'soothing', cradling: 'held in two hands',
  swiping: 'restless', poked: 'startled', agitated: 'too much',
};
// v1 pages only know seven kinds; finer words fold back into them.
const KIND_OF = { hovering: 'listening', petting: 'stroking', cradling: 'holding' };

// How fast a stroke moves (css px/s) -> the mood it pushes toward.
const SPEED_TO_MOOD = [[0, 0.03], [350, 0.17], [900, 0.45], [1800, 0.8], [2800, 1]];

const MOOD_BUCKETS = 48;
const MB = 4, MBS = 2;    // the mood field is stored one value per 4x4 cells
const BAYER = new Float32Array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16));

function hex(c) { c = c.replace('#', ''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); }
function mix(a, b, t) { return [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)); }
function rampAt(t) {
  const f = Math.min(0.9999, Math.max(0, t)) * (RAMP.length - 1), i = Math.floor(f);
  return mix(hex(RAMP[i]), hex(RAMP[i + 1]), f - i);
}
function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function luminance(c) { return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); }
function interp(table, v) {
  if (v <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (v < table[i][0]) {
    const [x0, y0] = table[i - 1], [x1, y1] = table[i];
    return y0 + (y1 - y0) * (v - x0) / (x1 - x0);
  }
  return table[table.length - 1][1];
}

// First-order RC low-pass, as in Made of Life's processing/low_pass.py.
class LowPass {
  constructor(tau) { this.tau = tau; this.v = 0; }
  step(vin, dt) { this.v += (1 - Math.exp(-dt / this.tau)) * (vin - this.v); return this.v; }
}

export function mountFrontDoor(el, opts = {}) {
  const o = Object.assign({
    cell: 0,             // fixed cell size in CSS px; 0 = automatic from cellMin/cellMax/columnsTarget
    cellMin: 3, cellMax: 6, columnsTarget: 280,   // fractional sizes are fine; snapped to device pixels
    moodTau: 6,          // seconds for the mood field to relax
    restMood: 0.2,       // where the world settles when nobody touches it (0.2 = Conway)
    motion: 'auto',      // 'auto' follows prefers-reduced-motion; or 'full' / 'reduced'
    adaptive: true,      // coarsen and slow down if the device can't keep up
    keyboard: true,      // focusable, arrow keys / Space / Enter
    label: 'A living cellular automaton. Touch, stroke, hold or poke it.',
    onRead: null,        // callback(reading) ~10x a second
    poison: [],          // elements whose text is poison to cells, so it stays readable over the grid
    poisonMode: 'glyphs',// 'glyphs': cells hug the letter shapes; 'words': a clear box per word
    poisonPad: 7,        // css px of clear space around the poison
  }, opts);

  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = o.motion === 'reduced' || (o.motion === 'auto' && mq.matches);
  const onMQ = () => { if (o.motion === 'auto') reduced = mq.matches; };
  mq.addEventListener ? mq.addEventListener('change', onMQ) : mq.addListener?.(onMQ);

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;position:absolute;left:0;top:0;image-rendering:pixelated;touch-action:none;cursor:crosshair;outline:none';
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.style.overflow = 'hidden';
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });

  // Screen reader and keyboard support.
  const uid = 'fd' + Math.random().toString(36).slice(2, 8);
  const hidden = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap';
  const help = document.createElement('span'), live = document.createElement('span');
  help.id = uid + 'h'; help.style.cssText = hidden;
  help.textContent = 'Arrow keys move a cursor and stroke the cells. Hold Shift to move fast. Tap Space or Enter to poke. Hold Space to rest your hand.';
  live.style.cssText = hidden; live.setAttribute('aria-live', 'polite');
  el.append(help, live);
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-roledescription', 'touchable cellular automaton');
  canvas.setAttribute('aria-label', o.label);
  canvas.setAttribute('aria-describedby', help.id);
  if (o.keyboard) canvas.tabIndex = 0;

  // Colour lookup: [moodBucket][state] -> packed RGBA (little-endian ABGR), plus its luminance.
  const S = MAXC + 1;
  const LUT = new Uint32Array(MOOD_BUCKETS * S), LUM = new Float32Array(MOOD_BUCKETS * S);
  for (let b = 0; b < MOOD_BUCKETS; b++) {
    const t = b / (MOOD_BUCKETS - 1);
    const bg = mix(hex(BG_CALM), hex(BG_WILD), t);
    const lc = rampAt(t), next = rampAt(Math.min(1, t + 0.3));
    const cols = [bg, lc, mix(next, bg, 0.25), mix(next, bg, 0.5), mix(next, bg, 0.72), mix(next, bg, 0.88)];
    cols.forEach((c, s) => { LUT[b * S + s] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; LUM[b * S + s] = luminance(c); });
  }
  const RB = LADDER.map(r => r.born.reduce((m, n) => m | (1 << n), 0));
  const RS = LADDER.map(r => r.survive.reduce((m, n) => m | (1 << n), 0));
  const RC = LADDER.map(r => r.C);
  const L = LADDER.length - 1;

  let W = 0, H = 0, MW = 0, MH = 0, cell = 8, k = 1, grid, next, mood, moodTmp, img, px, XM, XP, gen = 0;
  let poisonIdx = new Int32Array(0), pace = 1;
  let seed = 0x9e3779b9;
  const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };

  // Adaptive quality. Guess one step coarser on clearly weak devices.
  const weak = (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2;
  let coarse = weak ? 1.4 : 1, hzScale = 1, quality = weak ? 1 : 0;

  function pickCell(w, h) {
    const dpr = window.devicePixelRatio || 1;
    const c = (o.cell > 0 ? o.cell : Math.max(o.cellMin, Math.min(o.cellMax, Math.max(w, h) / o.columnsTarget))) * coarse;
    return Math.max(1, coarse > 1 ? Math.ceil(c * dpr) : Math.round(c * dpr)) / dpr;   // whole device pixels per cell: crisp, even squares
  }

  function build(keep) {
    const r = el.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const oW = W, oH = H, oMW = MW, oMH = MH, oGrid = grid, oMood = mood;
    cell = pickCell(w, h);
    k = 8 / cell;        // brush sizes are written for 8px cells; keep them the same size on screen
    W = Math.ceil(w / cell); H = Math.ceil(h / cell);
    MW = (W + MB - 1) >> MBS; MH = (H + MB - 1) >> MBS;
    grid = new Uint8Array(W * H); next = new Uint8Array(W * H);
    mood = new Float32Array(MW * MH).fill(o.restMood); moodTmp = new Float32Array(MW * MH);
    XM = new Int32Array(W); XP = new Int32Array(W);
    for (let x = 0; x < W; x++) { XM[x] = (x - 1 + W) % W; XP[x] = (x + 1) % W; }
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * cell + 'px'; canvas.style.height = H * cell + 'px';
    img = ctx.createImageData(W, H); px = new Uint32Array(img.data.buffer);
    if (keep && oGrid) {                // carry the living world across a resize or a quality change
      for (let y = 0; y < H; y++) { const sy = ((y * oH / H) | 0) * oW; for (let x = 0; x < W; x++) grid[y * W + x] = oGrid[sy + ((x * oW / W) | 0)]; }
      for (let y = 0; y < MH; y++) { const sy = ((y * oMH / MH) | 0) * oMW; for (let x = 0; x < MW; x++) mood[y * MW + x] = oMood[sy + ((x * oMW / MW) | 0)]; }
    } else sprinkle(W / 2, H / 2, Math.min(W, H) / 4 / k, 0.35);   // starting seed, as centre_seed() in main.py
    kb.x = Math.min(kb.x, W - 1); kb.y = Math.min(kb.y, H - 1);
    refreshPoison();
  }

  // ---- Poison: text over the grid stays readable because cells can't live under it ----
  const pc = document.createElement('canvas'), pctx = pc.getContext('2d', { willReadFrequently: true });
  function wordRects(root, fn) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const t = n.textContent, re = /\S+/g; let m;
      while ((m = re.exec(t))) {
        range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
        for (const r of range.getClientRects()) fn(r, m[0], n.parentElement);
      }
    }
  }
  function refreshPoison() {
    const els = (o.poison || []).filter(Boolean);
    if (!els.length || !W) { poisonIdx = new Int32Array(0); return; }
    const cr = canvas.getBoundingClientRect();
    pc.width = W; pc.height = H;
    pctx.clearRect(0, 0, W, H); pctx.fillStyle = '#fff'; pctx.textBaseline = 'middle';
    const pad = o.poisonPad / cell;
    let any = false;
    for (const e of els) wordRects(e, (r, word, pe) => {
      const x = (r.left - cr.left) / cell, y = (r.top - cr.top) / cell, w = r.width / cell, h = r.height / cell;
      if (x + w < -pad || y + h < -pad || x > W + pad || y > H + pad) return;
      any = true;
      if (o.poisonMode === 'words') { pctx.fillRect(x - pad, y - pad * 0.6, w + 2 * pad, h + 1.2 * pad); return; }
      const cs = getComputedStyle(pe), fs = parseFloat(cs.fontSize) / cell;
      pctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + fs + 'px ' + cs.fontFamily;
      const mw = pctx.measureText(word).width || w;
      pctx.save(); pctx.translate(x, y + h / 2); pctx.scale(w / mw, 1); pctx.fillText(word, 0, 0); pctx.restore();
    });
    if (!any) { poisonIdx = new Int32Array(0); return; }
    const a = pctx.getImageData(0, 0, W, H).data;
    let m = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) m[i] = a[i * 4 + 3] > 60;
    if (o.poisonMode !== 'words') {           // grow the glyphs outward by the pad: a clear halo round each letter
      const R = Math.max(1, Math.round(pad)), t = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) { let run = -1e9; const r0 = y * W;
        for (let x = 0; x < W; x++) { if (m[r0 + x]) run = x; if (x - run <= R) t[r0 + x] = 1; }
        run = 1e9; for (let x = W - 1; x >= 0; x--) { if (m[r0 + x]) run = x; if (run - x <= R) t[r0 + x] = 1; } }
      const u = new Uint8Array(W * H);
      for (let x = 0; x < W; x++) { let run = -1e9;
        for (let y = 0; y < H; y++) { if (t[y * W + x]) run = y; if (y - run <= R) u[y * W + x] = 1; }
        run = 1e9; for (let y = H - 1; y >= 0; y--) { if (t[y * W + x]) run = y; if (run - y <= R) u[y * W + x] = 1; } }
      m = u;
    }
    let n = 0; for (let i = 0; i < m.length; i++) n += m[i];
    poisonIdx = new Int32Array(n); n = 0;
    for (let i = 0; i < m.length; i++) if (m[i]) poisonIdx[n++] = i;
  }
  function applyPoison() { const g = grid; for (let i = 0; i < poisonIdx.length; i++) g[poisonIdx[i]] = 0; }

  function sprinkle(cx, cy, rad, density) {
    rad *= k;
    const r2 = rad * rad;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
      for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2 || rand() > density) continue;
        grid[((y % H + H) % H) * W + ((x % W + W) % W)] = 1;
      }
  }
  // Push the local mood toward a target (0 settled .. 1 wild) with soft falloff. Coords in cells.
  function touchMood(cx, cy, rad, target, amount) {
    const bx = cx / MB, by = cy / MB, br = Math.max(1, rad * k / MB), r2 = br * br;
    for (let y = Math.floor(by - br); y <= by + br; y++)
      for (let x = Math.floor(bx - br); x <= bx + br; x++) {
        const dx = x + 0.5 - bx, dy = y + 0.5 - by, d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const i = ((y % MH + MH) % MH) * MW + ((x % MW + MW) % MW), a = Math.min(1, amount * (1 - d2 / r2));
        mood[i] += (target - mood[i]) * a;
      }
  }
  const moodAt = (x, y) => mood[(Math.min(MH - 1, Math.max(0, y | 0) >> MBS)) * MW + (Math.min(MW - 1, Math.max(0, x | 0) >> MBS))];

  // One CA generation. Each cell uses the rung its patch's mood picks, ordered-dithered between rungs.
  function stepCA() {
    gen++;
    const ox = gen & 3, oy = (gen >> 2) & 3;
    for (let y = 0; y < H; y++) {
      const ym = ((y - 1 + H) % H) * W, y0 = y * W, yp = ((y + 1) % H) * W;
      const mrow = (y >> MBS) * MW, brow = ((y + oy) & 3) << 2;
      for (let x = 0; x < W; x++) {
        const i = y0 + x, f = mood[mrow + (x >> MBS)] * L;
        let r = f | 0; if (r < L && f - r > BAYER[brow + ((x + ox) & 3)]) r++;
        const s = grid[i];
        let ns;
        if (s >= 2) { ns = s + 1; if (ns >= RC[r]) ns = 0; }      // dying cells fade
        else {
          const xm = XM[x], xp = XP[x];
          const n = (grid[ym + xm] === 1) + (grid[ym + x] === 1) + (grid[ym + xp] === 1)
                  + (grid[y0 + xm] === 1) + (grid[y0 + xp] === 1)
                  + (grid[yp + xm] === 1) + (grid[yp + x] === 1) + (grid[yp + xp] === 1);
          if (s === 1) ns = (RS[r] >> n) & 1 ? 1 : (RC[r] > 2 ? 2 : 0);
          else ns = (RB[r] >> n) & 1 ? 1 : 0;
        }
        next[i] = ns;
      }
    }
    const t = grid; grid = next; next = t;
    applyPoison();
  }

  // Mood field relaxes toward rest and diffuses a little, so feelings spread.
  function relaxMood(dt) {
    const a = 1 - Math.exp(-dt / o.moodTau), d = Math.min(0.5, 6 * dt * 0.25);
    for (let y = 0; y < MH; y++) {
      const ym = ((y - 1 + MH) % MH) * MW, y0 = y * MW, yp = ((y + 1) % MH) * MW;
      for (let x = 0; x < MW; x++) {
        const i = y0 + x;
        const avg = (mood[ym + x] + mood[yp + x] + mood[y0 + (x - 1 + MW) % MW] + mood[y0 + (x + 1) % MW]) * 0.25;
        const m = mood[i] + (avg - mood[i]) * d;
        moodTmp[i] = m + (o.restMood - m) * a;
      }
    }
    const t = mood; mood = moodTmp; moodTmp = t;
  }

  function draw() {
    applyPoison();
    const B = MOOD_BUCKETS - 1;
    for (let y = 0; y < H; y++) {
      const mrow = (y >> MBS) * MW, brow = (y & 3) << 2, y0 = y * W;
      for (let x = 0; x < W; x++) {
        let b = (mood[mrow + (x >> MBS)] * B + BAYER[brow + (x & 3)]) | 0;   // dithered, so patches blend
        if (b > B) b = B;
        px[y0 + x] = LUT[b * S + grid[y0 + x]];
      }
    }
    if (kb.show && document.activeElement === canvas) {       // keyboard cursor: a thin ring
      const rr = Math.max(3, 9 / cell);
      for (let a = 0; a < 64; a++) {
        const x = Math.round(kb.x + rr * Math.cos(a / 64 * 6.2832)), y = Math.round(kb.y + rr * Math.sin(a / 64 * 6.2832));
        if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = INK;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---- Flash guard -----------------------------------------------------------
  // WCAG 2.3.1: no more than three flashes a second over a large area. The screen
  // is split into 4x3 regions; each frame their mean luminance is sampled. A swing
  // of 0.1 or more against the previous swing counts as a transition. Four in a
  // second (two flashes) and the world is slowed right down for three seconds.
  const GX = 4, GY = 3;
  const regions = Array.from({ length: GX * GY }, () => ({ ref: -1, dir: 0, times: [] }));
  let guardUntil = 0;
  const gSum = new Float32Array(GX * GY), gCnt = new Uint32Array(GX * GY);
  function flashGuard(t) {
    gSum.fill(0); gCnt.fill(0);
    const B = MOOD_BUCKETS - 1;
    for (let y = 1; y < H; y += 4) {
      const gy = Math.min(GY - 1, (y * GY / H) | 0), mrow = (y >> MBS) * MW;
      for (let x = 1; x < W; x += 4) {
        const g = gy * GX + Math.min(GX - 1, (x * GX / W) | 0);
        gSum[g] += LUM[((mood[mrow + (x >> MBS)] * B) | 0) * S + grid[y * W + x]]; gCnt[g]++;
      }
    }
    for (let g = 0; g < regions.length; g++) {
      const R = regions[g], lum = gSum[g] / Math.max(1, gCnt[g]);
      if (R.ref < 0) { R.ref = lum; continue; }
      const d = lum - R.ref;
      if (Math.abs(d) >= 0.1) {
        const dir = Math.sign(d);
        if (R.dir && dir !== R.dir) R.times.push(t);
        R.dir = dir; R.ref = lum;
      }
      while (R.times.length && t - R.times[0] > 1000) R.times.shift();
      if (R.times.length >= 4) guardUntil = t + 3000;
    }
  }

  // ---- Reading touch -------------------------------------------------------
  const pointers = new Map();          // id -> {x,y,t0,lastT,travel,speed,still,press,rev,leg,ux,uy,petting}
  const jabs = [];                     // timestamps of recent jabs
  const agitation = new LowPass(0.3);  // quick, like Made of Life's twitch filter
  const temper = new LowPass(3.0);     // slow, like its mood filter
  const intentLP = new LowPass(0.8);
  let lastTouch = performance.now(), lastHover = -1e9, lastX = -1, lastY = -1;
  let lastDetail = 'resting';
  const kb = { x: 0, y: 0, show: false, holding: false, lastKey: 0 };

  function toGrid(e) {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / cell, (e.clientY - r.top) / cell];
  }
  function pressureOf(e, p) {
    // Real pressure from pens and force-sensing screens; otherwise contact size as a proxy.
    if (e.pointerType === 'pen' || (e.pressure > 0 && e.pressure !== 0.5 && e.pressure !== 1)) return e.pressure;
    if (e.width > 1 && p) { p.area0 = p.area0 || e.width * e.height; return Math.min(1, 0.5 * (e.width * e.height) / p.area0); }
    return 0.5;
  }

  function start(id, x, y, t) {
    const p = { x, y, t0: t, lastT: t, travel: 0, speed: 0, still: 0, press: 0.5, rev: [], leg: 0, ux: 0, uy: 0, petting: false };
    pointers.set(id, p);
    lastTouch = t; lastX = x; lastY = y;
    sprinkle(x, y, 3, 0.4);
    return p;
  }
  function moveTo(p, x, y, t) {
    const dt = Math.max(1, t - p.lastT) / 1000, dx = x - p.x, dy = y - p.y;
    const dist = Math.hypot(dx, dy) * cell;     // css px
    p.speed = p.speed * 0.6 + (dist / dt) * 0.4;
    p.travel += dist;
    // Petting: a slow stroke that keeps turning back on itself.
    if (dist > 2) {
      const ux = dx * cell / dist, uy = dy * cell / dist;
      if ((p.ux || p.uy) && ux * p.ux + uy * p.uy < -0.3 && p.leg > 12) { p.rev.push(t); p.leg = 0; }
      p.ux = ux; p.uy = uy; p.leg += dist;
    }
    while (p.rev.length && t - p.rev[0] > 1600) p.rev.shift();
    p.petting = p.rev.length >= 2 && p.speed < 1200;
    // Continuous reading of intent: slow and light settles, fast and hard agitates.
    let target, amount;
    if (p.petting) { target = 0; amount = 0.16; }
    else {
      target = Math.min(1, Math.max(0, interp(SPEED_TO_MOOD, p.speed) + (p.press - 0.5) * 0.3));
      amount = 0.08 + 0.2 * Math.abs(target - o.restMood);
    }
    const e = Math.max(0, (target - o.restMood) / (1 - o.restMood));
    // Interpolate along the path so fast strokes leave a continuous line.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (1.5 * k)));
    for (let j = 1; j <= steps; j++) {
      const ix = p.x + dx * j / steps, iy = p.y + dy * j / steps;
      sprinkle(ix, iy, 2.5 + e * 3, 0.16 + e * 0.3);
      touchMood(ix, iy, 6 + e * 6, target, amount);
    }
    p.x = x; p.y = y; p.lastT = t; lastTouch = t; lastX = x; lastY = y;
  }
  function end(id, t, allowJab = true) {
    const p = pointers.get(id);
    if (!p) return;
    if (allowJab && t - p.t0 < 220 && p.travel < 24) {      // a jab: short and sharp
      jabs.push(t);
      const n = jabs.filter(j => t - j < 2000).length;
      const target = n === 1 ? 0.7 : n === 2 ? 0.88 : 1;   // startled, then escalating
      const force = (0.6 + 0.8 * p.press) * (reduced ? 0.7 : 1);
      touchMood(p.x, p.y, 12 * force, target, 0.8 * force);
      sprinkle(p.x, p.y, 6 * force, 0.5);
    }
    pointers.delete(id); lastTouch = t;
  }

  function down(e) {
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic or already-lifted pointer */ }
    const [x, y] = toGrid(e), p = start(e.pointerId, x, y, performance.now());
    p.press = pressureOf(e, p);
  }
  function move(e) {
    const p = pointers.get(e.pointerId);
    const [x, y] = toGrid(e), t = performance.now();
    if (!p) {                                   // mouse hover: the lightest touch
      if (e.pointerType === 'mouse') { touchMood(x, y, 6, 0.1, 0.03); sprinkle(x, y, 2, 0.04); lastHover = t; }
      return;
    }
    p.press = pressureOf(e, p);
    moveTo(p, x, y, t);
  }
  function up(e) { end(e.pointerId, performance.now()); }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  // Keyboard: arrows stroke (Shift = fast), Space/Enter tap = poke, Space held = rest a hand.
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function keyDown(e) {
    const t = performance.now();
    if (!kb.show) { kb.x = W / 2; kb.y = H / 2; kb.show = true; }
    const a = ARROWS[e.key];
    if (a) {
      e.preventDefault();
      if (kb.holding) return;
      const p = pointers.get('kb') || start('kb', kb.x, kb.y, t);
      const step = (e.shiftKey ? 48 : 10) / cell;
      kb.x = Math.min(W - 1, Math.max(0, kb.x + a[0] * step)); kb.y = Math.min(H - 1, Math.max(0, kb.y + a[1] * step));
      moveTo(p, kb.x, kb.y, t); kb.lastKey = t;
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      end('kb', t, false);
      start('kb', kb.x, kb.y, t); kb.holding = true;
    }
  }
  function keyUp(e) {
    if ((e.key === ' ' || e.key === 'Enter') && kb.holding) { kb.holding = false; end('kb', performance.now()); }
  }
  function blur() { end('kb', performance.now(), false); kb.holding = false; kb.show = false; }
  if (o.keyboard) {
    canvas.addEventListener('keydown', keyDown);
    canvas.addEventListener('keyup', keyUp);
    canvas.addEventListener('blur', blur);
  }

  // Held pointers: dwelling soothes and grows settled life underneath. Two or more hands cradle.
  function dwell(dt, t) {
    let holders = 0;
    for (const p of pointers.values()) {
      p.speed *= Math.exp(-dt / 0.15);
      p.still = p.speed < 120 ? p.still + dt : 0;
      if (p.still > 0.35) holders++;
    }
    const cradle = holders >= 2 ? 1.7 : 1, f = Math.min(3, dt * 60);
    for (const p of pointers.values()) if (p.still > 0.35) {
      touchMood(p.x, p.y, (5 + Math.min(10, p.still * 4)) * cradle, 0, 0.06 * (0.5 + p.press) * cradle * f);
      sprinkle(p.x, p.y, 2 + Math.min(6, p.still * 2), 0.05 * f);
    }
    if (pointers.has('kb') && !kb.holding && t - kb.lastKey > 350) end('kb', t, false);
    return holders;
  }

  let lastSaid = '', lastSaidT = 0;
  function read(dt, t, holders) {
    while (jabs.length && t - jabs[0] > 2000) jabs.shift();
    let speed = 0, still = 0, press = 0, petting = false, n = pointers.size, local = 0, first = null;
    for (const p of pointers.values()) {
      speed = Math.max(speed, p.speed); still = Math.max(still, p.still); press = Math.max(press, p.press);
      petting = petting || p.petting; first = first || p;
    }
    const raw = Math.min(1, speed / 2000 + jabs.length * 0.25);
    const a = agitation.step(raw, dt), tm = temper.step(raw, dt);
    let detail;
    if (jabs.length >= 3) detail = 'agitated';
    else if (n && holders >= 2) detail = 'cradling';
    else if (n && still > 0.35) detail = 'holding';
    else if (n && speed > 1400) detail = 'swiping';
    else if (n && petting) detail = 'petting';
    else if (n && speed > 30) detail = 'stroking';
    else if (jabs.length) detail = 'poked';
    else if (t - lastHover < 600) detail = 'hovering';
    else if (t - lastTouch > 4000) detail = 'resting';
    else detail = lastDetail === 'resting' ? 'resting' : 'listening';
    lastDetail = detail;

    let inst = 0;
    if (detail === 'holding' || detail === 'cradling') inst = -1;
    else if (detail === 'petting') inst = -0.8;
    else if (n) inst = Math.max(-1, Math.min(1, (speed - 600) / 1400));
    inst = Math.min(1, inst + jabs.length * 0.3);
    const intent = intentLP.step(inst, dt);

    let sum = 0; for (let i = 0; i < mood.length; i++) sum += mood[i];
    const mean = sum / mood.length;
    // Where the attention is: under the touch, or where it last was for a few seconds after.
    local = first ? moodAt(first.x, first.y) : (t - lastTouch < 6000 && lastX >= 0 ? moodAt(lastX, lastY) : mean);
    const rung = Math.max(0, Math.min(L, Math.round(local * L)));

    // Tell screen-reader users what changed, only while they are on the canvas, at most every 2 s.
    if (document.activeElement === canvas && t - lastSaidT > 2000) {
      const say = NOTES[detail] + ', ' + LADDER[rung].word;
      if (say !== lastSaid) { live.textContent = say; lastSaid = say; lastSaidT = t; }
    }
    return { kind: KIND_OF[detail] || detail, mood: mean, agitation: a, temper: tm,
             speed: Math.round(speed), pressure: n ? press : 0, dwell: still, jabs: jabs.length, touches: n,
             detail, note: NOTES[detail], state: LADDER[rung].word, rule: LADDER[rung].name, rung, local, intent,
             quality, reduced, guarded: t < guardUntil };
  }

  // Idle: an unseen goddess wanders slowly so the world never empties.
  function wander(t) {
    if (t - lastTouch < 3000) return;
    const s = t / 1000 * (reduced ? 0.4 : 1), x = W * (0.5 + 0.38 * Math.sin(s * 0.13)), y = H * (0.5 + 0.38 * Math.sin(s * 0.21 + 1));
    sprinkle(x, y, 3, 0.06);
  }

  // ---- Performance watch --------------------------------------------------
  // Every 1.5 s, check what share of the time went on simulating + drawing.
  // Over 55% (or frames under ~30 fps while busy) and it steps down: first slower
  // generations, then bigger cells, twice. The living world is carried over.
  let busy = 0, span = 0, frames = 0;
  const born = performance.now();
  function watch(ms, dt, t) {
    if (!o.adaptive || quality >= 3 || t - born < 1500) return;
    busy += ms; span += dt * 1000; frames++;
    if (span < 1500) return;
    const share = busy / span, fps = frames / (span / 1000);
    busy = span = frames = 0;
    if (share < 0.55 && !(fps < 30 && share > 0.3)) return;
    quality++;
    if (quality === 1) hzScale = 0.75;
    else { coarse *= 1.4; if (quality === 3) hzScale = 0.6; build(true); }
  }

  // ---- Loop ----------------------------------------------------------------
  let raf = 0, last = performance.now(), acc = 0, readAcc = 0, onScreen = true, running = true;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!onScreen || document.hidden) return;
    const t0 = performance.now();
    const holders = dwell(dt, t); relaxMood(dt); wander(t);
    const r = read(dt, t, holders);
    // Wilder worlds run faster: 8 to 24 generations a second; 3 with reduced motion; 6 under the flash guard.
    let hz = reduced ? 3 : (8 + 16 * Math.min(1, r.mood * 1.2 + r.agitation * 0.4)) * hzScale;
    if (t < guardUntil) hz = Math.min(hz, 6);
    hz *= pace;
    acc += dt;
    let n = 0; while (acc > 1 / hz && n < 3) { stepCA(); acc -= 1 / hz; n++; }
    if (n === 3) acc = 0;
    draw();
    if (n) flashGuard(t);
    watch(performance.now() - t0, dt, t);
    readAcc += dt;
    if (o.onRead && readAcc > 0.1) { readAcc = 0; o.onRead(r); }
  }
  const io = new IntersectionObserver(es => { onScreen = es[0].isIntersecting; });
  io.observe(el);
  let rt = 0;
  const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => build(true), 150); });
  build(false); ro.observe(el);
  raf = requestAnimationFrame(frame);

  return {
    pause() { if (running) { cancelAnimationFrame(raf); running = false; } },
    resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    reset() { build(false); },
    refreshPoison,
    setPoisonMode(m) { o.poisonMode = m; refreshPoison(); },
    setPace(p) { pace = Math.max(0.05, Math.min(1, p)); },
    setMotion(m) { o.motion = m; reduced = m === 'reduced' || (m === 'auto' && mq.matches); },
    get paused() { return !running; },
    destroy() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); clearTimeout(rt);
      mq.removeEventListener ? mq.removeEventListener('change', onMQ) : mq.removeListener?.(onMQ);
      canvas.remove(); help.remove(); live.remove();
    },
    ladder: LADDER.map(r => r.name),
    states: LADDER.map(r => r.word),
  };
}
