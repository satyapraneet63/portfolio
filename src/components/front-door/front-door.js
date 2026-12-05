/* front-door.js : a touchable cellular automaton.
 * Grown from Made of Life (Satya, Coding for Robotics, Nov 2026):
 *   https://github.com/satyapraneet63/C4R-Made-of-Life
 * Same Generations B/S/C logic and the same rule presets (Conway, Star Wars,
 * Brian's Brain, Spirals). Made of Life switched between two moods (CALM/WILD)
 * with a Schmitt trigger. Here the mood is a continuous FIELD over the grid:
 * every cell has its own mood (0 calm .. 1 wild), raised and lowered by touch,
 * and picks its rule from that number, dithering between neighbouring rules.
 *
 * Touch is read quantitatively (speed, pressure or contact size, dwell, jab vs
 * stroke) and turned into a qualitative reading: gentle strokes and holding
 * still soothe, jabs and fast swipes agitate. Nothing is recorded or sent.
 *
 * Self-contained module, no dependencies:
 *   import { mountFrontDoor } from './front-door.js';
 *   const door = mountFrontDoor(element, { cell: 4, onRead(r) {...} });
 * The element sets the size; the canvas fills it edge to edge (position it, give it a height).
 *   door.destroy();
 */

// Rule ladder, calm -> wild. Generations B/S/C notation, as in Made of Life's ca.py.
const LADDER = [
  { name: 'Conway',        born: [3],       survive: [2, 3],    C: 2 },
  { name: 'Star Wars',     born: [2],       survive: [3, 4, 5], C: 4 },
  { name: "Brian's Brain", born: [2],       survive: [],        C: 3 },
  { name: 'Spirals',       born: [2, 3, 4], survive: [2],       C: 5 },
];
const MAXC = 5;

// Monokai-rooted colour ramp for living cells, calm -> wild.
const RAMP = ['#A6E22E', '#66D9EF', '#AE81FF', '#F92672', '#FD971F'];
const BG_CALM = '#1d1e1a', BG_WILD = '#3d1534';

const MOOD_BUCKETS = 32;

function hex(c) { c = c.replace('#', ''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); }
function mix(a, b, t) { return [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)); }
function rampAt(t) {
  const f = Math.min(0.9999, Math.max(0, t)) * (RAMP.length - 1), i = Math.floor(f);
  return mix(hex(RAMP[i]), hex(RAMP[i + 1]), f - i);
}

// First-order RC low-pass, as in Made of Life's processing/low_pass.py.
class LowPass {
  constructor(tau) { this.tau = tau; this.v = 0; }
  step(vin, dt) { this.v += (1 - Math.exp(-dt / this.tau)) * (vin - this.v); return this.v; }
}

export function mountFrontDoor(el, opts = {}) {
  const o = Object.assign({
    cell: 0,             // fixed cell size in CSS px; 0 = automatic from cellMin/cellMax/columnsTarget
    cellMin: 3, cellMax: 6, columnsTarget: 280,
    moodTau: 6,          // seconds for the mood field to relax
    restMood: 0.08,      // where the world settles when nobody touches it
    onRead: null,        // callback(reading) ~10x a second
  }, opts);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;position:absolute;left:0;top:0;image-rendering:pixelated;touch-action:none;cursor:crosshair';
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.style.overflow = 'hidden';
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });

  // Colour lookup: [moodBucket][state] -> packed RGBA (little-endian ABGR).
  const LUT = new Uint32Array(MOOD_BUCKETS * (MAXC + 1));
  for (let b = 0; b < MOOD_BUCKETS; b++) {
    const t = b / (MOOD_BUCKETS - 1);
    const bg = mix(hex(BG_CALM), hex(BG_WILD), t);
    const live = rampAt(t), next = rampAt(Math.min(1, t + 0.35));
    const cols = [bg, live, mix(next, bg, 0.25), mix(next, bg, 0.5), mix(next, bg, 0.72), mix(next, bg, 0.88)];
    cols.forEach((c, s) => { LUT[b * (MAXC + 1) + s] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; });
  }
  // Per-rule neighbour lookups as bitmasks.
  const RB = LADDER.map(r => r.born.reduce((m, n) => m | (1 << n), 0));
  const RS = LADDER.map(r => r.survive.reduce((m, n) => m | (1 << n), 0));
  const RC = LADDER.map(r => r.C);

  let W = 0, H = 0, cell = 8, k = 1, grid, next, mood, moodTmp, img, px;
  let seed = 0x9e3779b9;
  const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };

  function build() {
    const r = el.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    cell = o.cell > 0 ? o.cell : Math.max(o.cellMin, Math.min(o.cellMax, Math.ceil(Math.max(w, h) / o.columnsTarget)));
    k = 8 / cell;        // brush sizes are written for 8px cells; keep them the same size on screen
    W = Math.ceil(w / cell); H = Math.ceil(h / cell);
    grid = new Uint8Array(W * H); next = new Uint8Array(W * H);
    mood = new Float32Array(W * H).fill(o.restMood); moodTmp = new Float32Array(W * H);
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * cell + 'px'; canvas.style.height = H * cell + 'px';
    img = ctx.createImageData(W, H); px = new Uint32Array(img.data.buffer);
    sprinkle(W / 2, H / 2, Math.min(W, H) / 4 / k, 0.35);   // starting seed, as centre_seed() in main.py
  }

  function sprinkle(cx, cy, rad, density) {
    rad *= k;
    const r2 = rad * rad;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
      for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2 || rand() > density) continue;
        grid[((y + H) % H) * W + ((x + W) % W)] = 1;
      }
  }
  // Push the local mood toward a target (0 calm .. 1 wild) with soft falloff.
  function touchMood(cx, cy, rad, target, amount) {
    rad *= k;
    const r2 = rad * rad;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
      for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const i = ((y + H) % H) * W + ((x + W) % W), k = amount * (1 - d2 / r2);
        mood[i] += (target - mood[i]) * Math.min(1, k);
      }
  }

  // One CA generation. Each cell uses the rule its local mood picks.
  function stepCA() {
    const L = LADDER.length - 1;
    for (let y = 0; y < H; y++) {
      const ym = ((y - 1 + H) % H) * W, y0 = y * W, yp = ((y + 1) % H) * W;
      for (let x = 0; x < W; x++) {
        const xm = (x - 1 + W) % W, xp = (x + 1) % W, i = y0 + x;
        const f = mood[i] * L;
        let r = f | 0; if (r < L && rand() < f - r) r++;
        const s = grid[i];
        let ns;
        if (s >= 2) { ns = s + 1; if (ns >= RC[r]) ns = 0; }      // dying cells fade
        else {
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
  }

  // Mood field relaxes toward rest and diffuses a little, so feelings spread.
  function relaxMood(dt) {
    const k = 1 - Math.exp(-dt / o.moodTau), d = 0.04;
    for (let y = 0; y < H; y++) {
      const ym = ((y - 1 + H) % H) * W, y0 = y * W, yp = ((y + 1) % H) * W;
      for (let x = 0; x < W; x++) {
        const i = y0 + x;
        const avg = (mood[ym + x] + mood[yp + x] + mood[y0 + (x - 1 + W) % W] + mood[y0 + (x + 1) % W]) * 0.25;
        let m = mood[i] + (avg - mood[i]) * d;
        moodTmp[i] = m + (o.restMood - m) * k;
      }
    }
    const t = mood; mood = moodTmp; moodTmp = t;
  }

  function draw() {
    const B = MOOD_BUCKETS - 1, S = MAXC + 1;
    for (let i = 0; i < px.length; i++) {
      const m = mood[i];
      px[i] = LUT[((m < 0 ? 0 : m > 1 ? B : (m * B) | 0)) * S + grid[i]];
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---- Reading touch -------------------------------------------------------
  const pointers = new Map();          // id -> {x,y,t0,lastT,travel,speed,still,press}
  const jabs = [];                     // timestamps of recent jabs
  const agitation = new LowPass(0.3);  // quick, like Made of Life's twitch filter
  const temper = new LowPass(3.0);     // slow, like its mood filter
  let lastTouch = performance.now();
  let lastKind = 'resting';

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
  function down(e) {
    canvas.setPointerCapture?.(e.pointerId);
    const [x, y] = toGrid(e), t = performance.now();
    const p = { x, y, t0: t, lastT: t, travel: 0, speed: 0, still: 0 };
    p.press = pressureOf(e, p);
    pointers.set(e.pointerId, p);
    lastTouch = t;
    sprinkle(x, y, 3, 0.4);
  }
  function move(e) {
    const p = pointers.get(e.pointerId);
    const [x, y] = toGrid(e), t = performance.now();
    if (!p) {                                   // mouse hover: the lightest touch
      if (e.pointerType === 'mouse') { touchMood(x, y, 6, 0, 0.02); sprinkle(x, y, 2, 0.04); }
      return;
    }
    const dt = Math.max(1, t - p.lastT) / 1000, dx = x - p.x, dy = y - p.y;
    const dist = Math.hypot(dx, dy) * cell;     // css px
    p.speed = p.speed * 0.6 + (dist / dt) * 0.4;
    p.travel += dist; p.press = pressureOf(e, p);
    // Interpolate along the path so fast strokes leave a continuous line.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (1.5 * k)));
    const wild = Math.min(1, p.speed / 2500) * (0.6 + 0.8 * p.press);
    for (let k = 1; k <= steps; k++) {
      const ix = p.x + dx * k / steps, iy = p.y + dy * k / steps;
      sprinkle(ix, iy, 2.5 + wild * 3, 0.18 + wild * 0.3);
      touchMood(ix, iy, 6 + wild * 6, wild > 0.25 ? 1 : 0, 0.08 + wild * 0.25);
    }
    p.x = x; p.y = y; p.lastT = t; lastTouch = t;
  }
  function up(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const t = performance.now();
    if (t - p.t0 < 220 && p.travel < 24) {      // a jab: short and sharp
      jabs.push(t);
      const force = 0.6 + 0.8 * p.press;
      touchMood(p.x, p.y, 12 * force, 1, 0.8 * force);
      sprinkle(p.x, p.y, 6 * force, 0.5);
    }
    pointers.delete(e.pointerId); lastTouch = t;
  }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  // Held pointers: dwelling soothes and grows calm life underneath.
  function dwell(dt, t) {
    for (const p of pointers.values()) {
      p.speed *= Math.exp(-dt / 0.15);
      p.still = p.speed < 120 ? p.still + dt : 0;
      if (p.still > 0.35) {
        touchMood(p.x, p.y, 5 + Math.min(10, p.still * 4), 0, 0.06 * (0.5 + p.press));
        sprinkle(p.x, p.y, 2 + Math.min(6, p.still * 2), 0.05);
      }
    }
  }

  function read(dt, t) {
    while (jabs.length && t - jabs[0] > 2000) jabs.shift();
    let speed = 0, still = 0, press = 0, n = pointers.size;
    for (const p of pointers.values()) { speed = Math.max(speed, p.speed); still = Math.max(still, p.still); press = Math.max(press, p.press); }
    const raw = Math.min(1, speed / 2000 + jabs.length * 0.25);
    const a = agitation.step(raw, dt), tm = temper.step(raw, dt);
    let kind;
    if (jabs.length >= 3) kind = 'agitated';
    else if (n && still > 0.35) kind = 'holding';
    else if (n && speed > 1400) kind = 'swiping';
    else if (n && speed > 30) kind = 'stroking';
    else if (jabs.length) kind = 'poked';
    else if (t - lastTouch > 4000) kind = 'resting';
    else kind = lastKind === 'resting' ? 'resting' : 'listening';
    lastKind = kind;
    let sum = 0; for (let i = 0; i < mood.length; i += 7) sum += mood[i];
    return { kind, mood: sum / Math.ceil(mood.length / 7), agitation: a, temper: tm,
             speed: Math.round(speed), pressure: n ? press : 0, dwell: still, jabs: jabs.length, touches: n };
  }

  // Idle: an unseen goddess wanders slowly so the world never empties.
  function wander(t) {
    if (t - lastTouch < 3000) return;
    const s = t / 1000, x = W * (0.5 + 0.38 * Math.sin(s * 0.13)), y = H * (0.5 + 0.38 * Math.sin(s * 0.21 + 1));
    sprinkle(x, y, 3, 0.06);
  }

  // ---- Loop ----------------------------------------------------------------
  let raf = 0, last = performance.now(), acc = 0, readAcc = 0, visible = true, running = true;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!visible) return;
    dwell(dt, t); relaxMood(dt); wander(t);
    const r = read(dt, t);
    // Wilder worlds run faster: 10 to 28 generations a second (6 with reduced motion).
    const hz = reduced ? 6 : 10 + 18 * Math.min(1, r.mood * 1.4 + r.agitation * 0.4);
    acc += dt;
    let n = 0; while (acc > 1 / hz && n < 3) { stepCA(); acc -= 1 / hz; n++; }
    if (n === 3) acc = 0;
    draw();
    readAcc += dt;
    if (o.onRead && readAcc > 0.1) { readAcc = 0; o.onRead(r); }
  }
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; });
  io.observe(el);
  let rt = 0;
  const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(build, 150); });
  build(); ro.observe(el);
  raf = requestAnimationFrame(frame);

  return {
    pause() { if (running) { cancelAnimationFrame(raf); running = false; } },
    resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    reset() { build(); },
    destroy() { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); canvas.remove(); },
    ladder: LADDER.map(r => r.name),
  };
}
