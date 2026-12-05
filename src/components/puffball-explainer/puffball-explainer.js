/* puffball-explainer.js : poke Puffball v1 and watch what its Arduino sees.
 *
 * Puffball v1 (Satya with two teammates, Embedded Systems & Soft
 * Robotics, UAL CCI, Oct to Dec 2026): https://github.com/satyapraneet63/ESaSR-Puffball-v1
 *
 * TAKEN FROM THE PROJECT (repo code and README, 4 Dec 2026):
 *  - Squeeze sensor: knitted conductive fabric, 5 V -> fabric -> A0 -> 1.5 Mohm -> GND.
 *    Readings ~50 at rest, ~200 light, ~330 medium, ~450-490 firm, ~540 over a fist,
 *    1023 fully scrunched; holds stay flat; back to rest within a second.
 *  - Two thresholds: ON above 150, OFF below 50. One read = 20 ms average (one mains cycle).
 *  - Chirp (Testing/04_SqueezeSqueak): 1800 -> 4200 Hz in 300 Hz steps every 20 ms,
 *    120 ms pause, repeated while squeezed.
 *  - LED matrix (12 x 8): bar from 60 (empty) to 600 (full), thin when released,
 *    full height when squeezed, one dot on the top row marks the ON threshold.
 *  - Air: two shared pumps (inflate, deflate), two manifolds, one 3-way valve per leg.
 *    A 3-way valve never closes: each leg is always open to one manifold.
 *  - Gaits (Code/SoftRobot/Gaits.h): RELAX, WALK, RIPPLE, PUFF with the same masks,
 *    pump and hold times; 30 ms valve settle; a pump only runs if a leg is on its side.
 *  - Legs zip-tied so only the tip extends. It wobbles; it does not walk.
 *
 * GUESSED OR ILLUSTRATIVE (flagged in the UI too):
 *  - The air model (fill speeds, how fast a stopped manifold leaks) is made up to show
 *    the behaviour described in the report; nothing was measured. Leak back through a
 *    stopped pump is the write-up's own inference.
 *  - Which corner each leg number sits on (only "1 and 3 are a diagonal pair" is known).
 *  - The squeeze -> reading curve between the graded test points.
 *  - The gait code never ran on the finished robot; this shows what it was written to do.
 *  - The "valves that seal" switch is a v2 idea from the report, not something built.
 *
 * Self-contained, no dependencies:
 *   import { mountPuffball } from './puffball-explainer.js';
 *   const pb = mountPuffball(element, { notes: true, onReading(r) {} });
 *   pb.play('WALK'); pb.stop(); pb.setSound(true); pb.destroy();
 * Colours and fonts come from CSS custom properties (--pbx-*) with Monokai fallbacks.
 */

const SENSOR = { REST: 45, ON: 150, OFF: 50, BAR_REST: 60, BAR_FULL: 600, TICK_MS: 20 };
const CHIRP = { START: 1800, END: 4200, STEP: 300, STEP_MS: 20, PAUSE_MS: 120 };
// squeeze strength 0..1 -> A0 reading, through the graded-test points
const CURVE = [[0, 45], [0.25, 200], [0.45, 330], [0.7, 470], [0.82, 540], [1, 1023]];
const L1 = 1, L2 = 2, L3 = 4, L4 = 8, ALL = 15;
const GAITS = {
  RELAX:  { loop: false, steps: [[0, 2000, 0]] },
  WALK:   { loop: true,  steps: [[L1 | L3, 2000, 500], [L2 | L4, 2000, 500]] },
  RIPPLE: { loop: true,  steps: [[L1, 1500, 300], [L2, 1500, 300], [L3, 1500, 300], [L4, 1500, 300]] },
  PUFF:   { loop: true,  steps: [[ALL, 2500, 1000], [0, 2500, 1000]] },
};
const SETTLE_MS = 30;
// leg corners in body space (x right, z away from viewer). 1 & 3 diagonal, as in WALK.
const LEGS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// illustrative air constants (per second)
const AIR = { LEG: 7, PUMP: 5, LEAK: 0.9, VOL: 0.55, PMAX: 1, VAC: -0.6 };

const CSS = `
.pbx{--a:var(--pbx-bg,#272822);--b:var(--pbx-bg2,#1e1f1c);--ink:var(--pbx-ink,#f8f8f2);--dim:var(--pbx-dim,#a8a89c);--line:var(--pbx-line,#3e3d32);
--pink:var(--pbx-pink,#f92672);--green:var(--pbx-green,#a6e22e);--yellow:var(--pbx-yellow,#e6db74);--cyan:var(--pbx-cyan,#66d9ef);--orange:var(--pbx-orange,#fd971f);--purple:var(--pbx-purple,#ae81ff);
display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:14px;color:var(--ink);font-family:var(--pbx-sans,"IBM Plex Sans",system-ui,sans-serif);font-size:15px;line-height:1.45}
.pbx *{box-sizing:border-box;min-width:0}
.pbx .m{font-family:var(--pbx-mono,"IBM Plex Mono",ui-monospace,monospace);font-size:12.5px}
.pbx-stage{position:relative;background:var(--b);border:1px solid var(--line);border-radius:8px;overflow:hidden;min-height:320px;align-self:start;aspect-ratio:1/1.05;max-height:86svh}
.pbx-robot{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;display:block}
.pbx-robot.on{cursor:grabbing}
.pbx-dome{position:absolute;pointer-events:none;background:none;border:0;border-radius:50% 50% 12% 12%;padding:0;color:transparent}
.pbx-dome:focus-visible{outline:2px solid var(--yellow);outline-offset:4px}
.pbx-hint{position:absolute;left:12px;top:10px;margin:0;color:var(--ink);opacity:.85;pointer-events:none}
.pbx-cap{position:absolute;right:12px;bottom:9px;color:var(--dim);pointer-events:none}
.pbx-side{display:grid;gap:14px;align-content:start}
.pbx-card{background:var(--b);border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.pbx-card header{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}
.pbx-card h4{margin:0;font-family:var(--pbx-display,"Space Grotesk",sans-serif);font-size:17px;color:var(--yellow);font-weight:700}
.pbx-row{display:grid;grid-template-columns:minmax(0,150px) 1fr;gap:12px;align-items:center}
.pbx-matrix{width:100%;aspect-ratio:12/8;display:block;background:#141512;border-radius:4px}
.pbx-read b{display:block;font-family:var(--pbx-display,"Space Grotesk",sans-serif);font-size:30px;line-height:1;font-variant-numeric:tabular-nums}
.pbx-read span{display:block;color:var(--dim)}
.pbx-read .pbx-state{color:var(--dim);margin-top:4px}
.pbx-read .pbx-state.sq{color:var(--pink)}
.pbx-plot,.pbx-air{width:100%;display:block;margin-top:10px}
.pbx-plot{height:96px}
.pbx-air{aspect-ratio:320/170}
.pbx-note{margin:10px 0 0;color:var(--dim);border-left:2px dashed var(--purple);padding-left:10px}
.pbx-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center}
.pbx-btns>span{color:var(--dim);margin-right:2px}
.pbx-btn{font:inherit;font-family:var(--pbx-mono,"IBM Plex Mono",ui-monospace,monospace);font-size:12.5px;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:4px;padding:7px 10px;min-height:34px;cursor:pointer}
.pbx-btn:hover{border-color:var(--dim)}
.pbx-btn[aria-pressed=true]{border-color:var(--green);color:var(--green)}
.pbx-btn:focus-visible,.pbx-seal input:focus-visible{outline:2px solid var(--yellow);outline-offset:2px}
.pbx-seal{display:flex;gap:8px;align-items:center;margin-top:10px;color:var(--ink);cursor:pointer}
.pbx-seal input{accent-color:var(--purple);width:18px;height:18px}
.pbx-status{margin-top:8px;color:var(--dim);min-height:1.4em}
.pbx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media(max-width:760px){.pbx{grid-template-columns:1fr}.pbx-stage{min-height:300px;aspect-ratio:4/3.6}}
`;

function injectStyle() {
  if (document.getElementById('pbx-style')) return;
  const s = document.createElement('style');
  s.id = 'pbx-style';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function curve(s) {
  for (let i = 1; i < CURVE.length; i++) {
    if (s <= CURVE[i][0]) {
      const [x0, y0] = CURVE[i - 1], [x1, y1] = CURVE[i];
      return y0 + (y1 - y0) * (s - x0) / (x1 - x0);
    }
  }
  return 1023;
}
const toCols = v => clamp(Math.trunc((v - SENSOR.BAR_REST) * 12 / (SENSOR.BAR_FULL - SENSOR.BAR_REST)), 0, 12);
function hexRgb(h) { h = h.trim().replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
function mixHex(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; }

export function mountPuffball(el, opts = {}) {
  injectStyle();
  const notes = opts.notes !== false;
  const root = document.createElement('div');
  root.className = 'pbx';
  root.innerHTML = `
  <div class="pbx-stage">
    <canvas class="pbx-robot" aria-hidden="true"></canvas>
    <button class="pbx-dome" type="button" aria-label="Squeeze Puffball's dome. Hold Space or Enter; hold longer to squeeze harder.">squeeze</button>
    <p class="pbx-hint m">// press the dome · drag down to squeeze harder</p>
    <span class="pbx-cap m">drawn from photos · not to scale</span>
  </div>
  <div class="pbx-side">
    <section class="pbx-card">
      <header><h4>What the Arduino reads</h4><button class="pbx-btn pbx-sound" type="button" aria-pressed="false">sound off</button></header>
      <div class="pbx-row">
        <canvas class="pbx-matrix" role="img" aria-label="The robot's 12 by 8 LED matrix, showing squeeze strength as a bar"></canvas>
        <div class="pbx-read m"><b class="pbx-val">45</b><span>of 1023, pin A0</span><span class="pbx-state">released</span></div>
      </div>
      <canvas class="pbx-plot" role="img" aria-label="Live plot of the sensor reading with the ON and OFF thresholds"></canvas>
      <p class="pbx-note m">Chirps above 150, stops below 50. Two lines, so it doesn't flicker at the edge. It reads how hard and how long, not where or what kind of touch.</p>
    </section>
    <section class="pbx-card">
      <header><h4>The legs</h4><span class="m" style="color:var(--dim)">separate from the squeeze</span></header>
      <canvas class="pbx-air" role="img" aria-label="Air diagram: two pumps, two manifolds, four valves, four legs"></canvas>
      <div class="pbx-status m" aria-live="polite">idle · legs limp</div>
      <div class="pbx-btns"><span class="m">gait</span>
        <button class="pbx-btn" data-g="WALK" type="button" aria-pressed="false">walk</button>
        <button class="pbx-btn" data-g="RIPPLE" type="button" aria-pressed="false">ripple</button>
        <button class="pbx-btn" data-g="PUFF" type="button" aria-pressed="false">puff</button>
        <button class="pbx-btn" data-g="RELAX" type="button" aria-pressed="false">relax</button>
        <button class="pbx-btn" data-stop type="button">stop</button>
      </div>
      <div class="pbx-btns"><span class="m">leg</span>
        ${[0, 1, 2, 3].map(i => `<button class="pbx-btn" data-leg="${i}" type="button" aria-pressed="false">${i + 1}</button>`).join('')}
      </div>
      <label class="pbx-seal m"><input type="checkbox" class="pbx-sealbox"> v2 idea: valves that hold air</label>
      <p class="pbx-note m">Gaits are the ones in the robot's code, which never ran on the finished robot. The air here is a sketch, not a measurement. Watch an inflated leg sag while it "holds": 3-way valves never close.</p>
    </section>
  </div>`;
  el.appendChild(root);

  const $ = s => root.querySelector(s);
  const robot = $('.pbx-robot'), domeBtn = $('.pbx-dome'), matrixC = $('.pbx-matrix'), plotC = $('.pbx-plot'), airC = $('.pbx-air');
  const valEl = $('.pbx-val'), stateEl = $('.pbx-state'), statusEl = $('.pbx-status'), soundBtn = $('.pbx-sound'), sealBox = $('.pbx-sealbox');
  const cs = getComputedStyle(root);
  const C = {};
  for (const k of ['ink', 'dim', 'line', 'pink', 'green', 'yellow', 'cyan', 'orange', 'purple']) C[k] = (cs.getPropertyValue('--' + k).trim() || '#888');
  C.b = cs.getPropertyValue('--b').trim() || '#1e1f1c';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- state ----------
  const st = {
    s: 0, sTarget: 0, pressX: 0, pressing: false, startY: 0, drag: 0, pen: 0, kbd: 0, kbdAt: 0,
    reading: SENSOR.REST, value: SENSOR.REST, squeezed: false, chirpHz: 0, lastStep: 0, chirpAt: -1e9,
    hist: [], simMs: 0, acc: 0,
    // air
    p: [0, 0, 0, 0], P: { inf: 0, def: 0 }, valveInf: [false, false, false, false], infOn: false, defOn: false,
    gait: null, idx: 0, phase: 'idle', t0: 0, needInf: false, needDef: false, manual: 0, sealed: false,
    // body springs
    h: 0, hv: 0, th: 0, thv: 0,
  };
  const geo = { W: 0, H: 0, cx: 0, gy: 0, R: 0, dome: null };

  // ---------- sizing ----------
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  function fit(c) {
    const r = c.getBoundingClientRect(), d = dpr();
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0);
    return { ctx, w: r.width, h: r.height };
  }
  function layout() {
    const r = robot.getBoundingClientRect();
    geo.W = r.width; geo.H = r.height;
    geo.R = clamp(Math.min(r.width / 4.2, r.height / 4.1), 44, 120);
    geo.cx = r.width * 0.42;
    geo.gy = r.height * 0.8;
  }
  const ro = new ResizeObserver(() => { layout(); start(); });
  ro.observe(robot); ro.observe(matrixC); ro.observe(plotC); ro.observe(airC);

  // ---------- squeeze input ----------
  function inBody(x, y) {
    const d = geo.dome; if (!d) return false;
    const dx = (x - d.x) / (d.rx * 1.15), dy = (y - d.y) / (d.ry * 1.4);
    return dx * dx + dy * dy < 1.2 || (Math.abs(x - d.x) < d.rx * 1.1 && y > d.y - d.ry && y < d.y + geo.R * 0.5);
  }
  function onDown(e) {
    const r = robot.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (!inBody(x, y)) return;
    e.preventDefault();
    robot.setPointerCapture(e.pointerId);
    st.pressing = true; st.startY = y; st.drag = 0;
    st.pressX = clamp((x - geo.dome.x) / geo.dome.rx, -0.45, 0.45);
    st.pen = (e.pointerType !== 'mouse' && e.pressure > 0 && e.pressure !== 0.5) ? e.pressure : 0;
    robot.classList.add('on');
    start();
  }
  function onMove(e) {
    if (!st.pressing) return;
    const r = robot.getBoundingClientRect(), y = e.clientY - r.top, x = e.clientX - r.left;
    st.drag = clamp((y - st.startY) / (geo.R * 1.1), 0, 1);
    st.pressX = clamp((x - geo.dome.x) / geo.dome.rx, -0.45, 0.45);
    if (e.pointerType !== 'mouse' && e.pressure > 0 && e.pressure !== 0.5) st.pen = e.pressure;
  }
  function onUp() { st.pressing = false; robot.classList.remove('on'); }
  robot.addEventListener('pointerdown', onDown);
  robot.addEventListener('pointermove', onMove);
  robot.addEventListener('pointerup', onUp);
  robot.addEventListener('pointercancel', onUp);
  domeBtn.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); st.kbd = 1; st.kbdAt = performance.now(); st.pressX = 0; start(); }
  });
  domeBtn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') st.kbd = 0; });
  domeBtn.addEventListener('blur', () => { st.kbd = 0; });

  // ---------- sound (off until asked) ----------
  let actx = null, osc = null, gain = null, soundOn = false;
  function setSound(on) {
    soundOn = !!on;
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.textContent = soundOn ? 'sound on' : 'sound off';
    if (soundOn && !actx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      actx = new AC(); osc = actx.createOscillator(); gain = actx.createGain();
      osc.type = 'square'; gain.gain.value = 0; osc.connect(gain).connect(actx.destination); osc.start();
    }
    if (actx && actx.state === 'suspended') actx.resume();
    if (!soundOn && gain) gain.gain.setTargetAtTime(0, actx.currentTime, 0.005);
  }
  soundBtn.addEventListener('click', () => setSound(!soundOn));
  if (opts.sound) setSound(true);
  function piezo(hz) {
    if (!soundOn || !actx) return;
    const t = actx.currentTime;
    if (hz > 0) { osc.frequency.setValueAtTime(hz, t); gain.gain.setTargetAtTime(0.035, t, 0.002); }
    else gain.gain.setTargetAtTime(0, t, 0.004);
  }

  // ---------- sensor tick: the Arduino loop, 20 ms ----------
  function sensorTick() {
    const now = st.simMs;
    let s = 0;
    if (st.pressing) s = Math.max(0.36 + 0.64 * st.drag, st.pen);
    if (st.kbd) s = Math.max(s, clamp(0.36 + (performance.now() - st.kbdAt) / 2600, 0, 1));
    st.sTarget = s;
    const rest = SENSOR.REST + 6 * Math.sin(now / 6100) + 3 * Math.sin(now / 1700);
    const target = s > 0 ? curve(s) : rest;
    const tau = target > st.reading ? 60 : 200;
    st.reading += (target - st.reading) * (1 - Math.exp(-SENSOR.TICK_MS / tau));
    const noise = (Math.random() - 0.5) * (s > 0 ? 10 : 7);
    st.value = clamp(Math.round(st.reading + noise), 0, 1023);
    if (!st.squeezed && st.value > SENSOR.ON) st.squeezed = true;
    if (st.squeezed && st.value < SENSOR.OFF) st.squeezed = false;
    // updateSqueak(), as in 04_SqueezeSqueak
    if (!st.squeezed) { if (st.chirpHz) piezo(0); st.chirpHz = 0; }
    else if (st.chirpHz === 0) {
      if (now - st.lastStep >= CHIRP.PAUSE_MS) { st.chirpHz = CHIRP.START; piezo(st.chirpHz); st.lastStep = now; st.chirpAt = now; }
    } else if (now - st.lastStep >= CHIRP.STEP_MS) {
      st.chirpHz += CHIRP.STEP;
      if (st.chirpHz > CHIRP.END) { piezo(0); st.chirpHz = 0; } else piezo(st.chirpHz);
      st.lastStep = now;
    }
    st.hist.push(st.value, st.squeezed ? 1 : 0);
    if (st.hist.length > 800) st.hist.splice(0, st.hist.length - 800);
    if (opts.onReading) opts.onReading({ value: st.value, squeezed: st.squeezed, chirpHz: st.chirpHz });
  }

  // ---------- air: Behaviour + Pneumatics, as in the SoftRobot code ----------
  function applyStep(mask, pumpMs) {
    st.infOn = st.defOn = false;
    st.needInf = st.needDef = false;
    for (let i = 0; i < 4; i++) { st.valveInf[i] = !!(mask & (1 << i)); if (st.valveInf[i]) st.needInf = true; else st.needDef = true; }
    st.pumpMs = pumpMs; st.phase = 'settling'; st.t0 = st.simMs;
  }
  function play(name) {
    const g = GAITS[name]; if (!g) return;
    st.gait = name; st.idx = 0; st.manual = 0;
    applyStep(g.steps[0][0], g.steps[0][1]);
    syncButtons();
  }
  function legToggle(i) {
    st.gait = null;
    st.manual = 0; for (let k = 0; k < 4; k++) if (st.valveInf[k]) st.manual |= 1 << k;
    st.manual ^= 1 << i;
    applyStep(st.manual, 1500);
    syncButtons();
  }
  function stop() { st.gait = null; st.infOn = st.defOn = false; st.phase = 'idle'; syncButtons(); }
  function airTick(dtMs) {
    const now = st.simMs;
    if (st.phase === 'settling' && now - st.t0 >= SETTLE_MS) {
      st.infOn = st.needInf; st.defOn = st.needDef; st.phase = 'pumping'; st.t0 = now;
    } else if (st.phase === 'pumping' && now - st.t0 >= st.pumpMs) {
      st.infOn = st.defOn = false; st.phase = 'holding'; st.t0 = now;
    } else if (st.phase === 'holding') {
      const g = st.gait && GAITS[st.gait];
      const hold = g ? g.steps[st.idx][2] : 4000;
      if (now - st.t0 >= hold) {
        if (!g) { st.phase = 'idle'; syncButtons(); return; }
        st.idx++;
        if (st.idx >= g.steps.length) { if (!g.loop) { st.gait = null; st.phase = 'idle'; syncButtons(); return; } st.idx = 0; }
        applyStep(g.steps[st.idx][0], g.steps[st.idx][1]);
      }
    }
    const dt = dtMs / 1000, P = st.P;
    const pumping = st.phase === 'pumping' || st.phase === 'settling';
    for (let i = 0; i < 4; i++) {
      if (st.sealed && !pumping) continue;          // v2 idea: a valve that can shut
      const m = st.valveInf[i] ? 'inf' : 'def';
      const q = AIR.LEG * (P[m] - st.p[i]) * dt;
      st.p[i] += q; P[m] -= q * AIR.VOL;
    }
    if (st.infOn) P.inf += AIR.PUMP * (AIR.PMAX - P.inf) * dt; else P.inf -= AIR.LEAK * P.inf * dt;
    if (st.defOn) P.def += AIR.PUMP * (AIR.VAC - P.def) * dt; else P.def -= AIR.LEAK * P.def * dt;
  }
  function statusText() {
    const legs = st.p.map((p, i) => p > 0.25 ? i + 1 : null).filter(Boolean);
    const up = legs.length ? `legs ${legs.join(', ')} up` : 'legs limp';
    if (st.phase === 'idle') return `idle · ${up}`;
    const name = st.gait ? `${st.gait.toLowerCase()} step ${st.idx + 1}/${GAITS[st.gait].steps.length}` : 'manual';
    const ph = st.phase === 'pumping' ? `pumping ${st.pumpMs} ms` : st.phase === 'holding' ? (st.sealed ? 'holding (sealed)' : 'holding · leaking') : 'valves switching';
    return `${name} · ${ph} · ${up}`;
  }
  function syncButtons() {
    root.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === st.gait)));
    root.querySelectorAll('[data-leg]').forEach(b => b.setAttribute('aria-pressed', String(!st.gait && st.phase !== 'idle' && st.valveInf[+b.dataset.leg])));
  }
  root.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { play(b.dataset.g); start(); }));
  root.querySelector('[data-stop]').addEventListener('click', () => { stop(); start(); });
  root.querySelectorAll('[data-leg]').forEach(b => b.addEventListener('click', () => { legToggle(+b.dataset.leg); start(); }));
  sealBox.addEventListener('change', () => { st.sealed = sealBox.checked; start(); });

  // ---------- drawing: robot ----------
  function legLen(i) { const p = st.p[i]; return geo.R * (0.56 + 0.36 * clamp(p, 0, 1) + 0.08 * clamp(p, -1, 0)); }
  function drawRobot() {
    const { ctx, w, h } = fit(robot);
    const R = geo.R, cx = geo.cx, gy = geo.gy, s = st.s;
    ctx.clearRect(0, 0, w, h);
    // squared paper
    ctx.strokeStyle = C.line; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0.5; x < w; x += 24) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = 0.5; y < h; y += 24) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke(); ctx.globalAlpha = 1;
    // ground
    ctx.strokeStyle = C.dim; ctx.globalAlpha = 0.5; ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(12, gy + 0.5); ctx.lineTo(w - 12, gy + 0.5); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;

    // project legs: yaw 28deg, depth lifts far feet
    const yaw = 0.49, ca = Math.cos(yaw), sa = Math.sin(yaw);
    const legsP = LEGS.map(([x, z], i) => {
      const X = x * ca - z * sa, Z = x * sa + z * ca;
      return { i, X, Z, L: legLen(i) };
    });
    // body pose from leg lengths (spring towards it)
    const meanL = legsP.reduce((a, l) => a + l.L, 0) / 4;
    const right = legsP.filter(l => l.X > 0), left = legsP.filter(l => l.X <= 0);
    const avg = a => a.reduce((t, l) => t + l.L, 0) / a.length;
    const span = R * 0.62 * 2 * Math.max(...legsP.map(l => Math.abs(l.X)));
    const thT = Math.atan2(avg(left) - avg(right), span) * 0.9;
    const hT = meanL - R * 0.06 * s;
    if (!st.h) st.h = hT;
    st.h += st.hv * frameDt; st.th += st.thv * frameDt;
    const k = 140, c = reduce ? 24 : 7;
    st.hv += (k * (hT - st.h) - c * st.hv) * frameDt;
    st.thv += (k * (thT - st.th) - c * st.thv) * frameDt;
    const bodyY = gy - st.h - R * 0.08;
    const rot = (px, py) => { const cs_ = Math.cos(st.th), sn = Math.sin(st.th); return [cx + px * cs_ - py * sn, bodyY + px * sn + py * cs_]; };

    const drawLeg = (l, far) => {
      const [ax, ay] = rot(l.X * R * 0.6, -l.Z * R * 0.1);
      const fx = cx + l.X * R * 0.78, fy = gy - l.Z * R * 0.16;
      const dx = fx - ax, dy = fy - ay, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
      const p = st.p[l.i], w0 = R * 0.2, tipW = w0 * (1 + 0.3 * clamp(p, 0, 1) - 0.18 * clamp(-p, 0, 1));
      const fixed = Math.min(len * 0.7, R * 0.36);
      const body = far ? '#bdb9ae' : '#e4e0d5';
      const tint = p > 0 ? mixHex(body, C.pink, clamp(p, 0, 1) * 0.55) : p < 0 ? mixHex(body, C.cyan, clamp(-p, 0, 1) * 0.45) : body;
      ctx.save();
      ctx.globalAlpha = far ? 0.8 : 1;
      // upper (zip-tied) part
      ctx.fillStyle = body; ctx.strokeStyle = '#7d7a70'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax + nx * w0 / 2, ay + ny * w0 / 2);
      ctx.lineTo(ax + ux * fixed + nx * w0 / 2, ay + uy * fixed + ny * w0 / 2);
      ctx.lineTo(ax + ux * fixed - nx * w0 / 2, ay + uy * fixed - ny * w0 / 2);
      ctx.lineTo(ax - nx * w0 / 2, ay - ny * w0 / 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // tip: the part that extends
      const tx = ax + ux * fixed, ty = ay + uy * fixed, tl = len - fixed;
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.moveTo(tx + nx * w0 / 2, ty + ny * w0 / 2);
      ctx.quadraticCurveTo(tx + ux * tl * 0.5 + nx * tipW / 2, ty + uy * tl * 0.5 + ny * tipW / 2, fx + nx * tipW * 0.25, fy + ny * tipW * 0.25);
      ctx.quadraticCurveTo(fx + ux * tipW * 0.3, fy + uy * tipW * 0.3, fx - nx * tipW * 0.25, fy - ny * tipW * 0.25);
      ctx.quadraticCurveTo(tx + ux * tl * 0.5 - nx * tipW / 2, ty + uy * tl * 0.5 - ny * tipW / 2, tx - nx * w0 / 2, ty - ny * w0 / 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // zip ties
      ctx.strokeStyle = '#3a3a34'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (let t = 1; t <= 3; t++) {
        const f = fixed * t / 3.4, bx = ax + ux * f, by = ay + uy * f, ww = w0 * 0.58;
        ctx.beginPath(); ctx.moveTo(bx + nx * ww, by + ny * ww); ctx.lineTo(bx - nx * ww, by - ny * ww); ctx.stroke();
      }
      ctx.restore();
      if (notes) {
        ctx.fillStyle = far ? C.dim : C.ink; ctx.font = `500 11px ${cs.getPropertyValue('--pbx-mono') || '"IBM Plex Mono",monospace'}`;
        ctx.textAlign = 'center'; ctx.fillText(String(l.i + 1), fx + l.X * 12, fy + 15 - l.Z * 2);
      }
    };

    const far = legsP.filter(l => l.Z > 0).sort((a, b) => b.Z - a.Z), near = legsP.filter(l => l.Z <= 0).sort((a, b) => b.Z - a.Z);
    far.forEach(l => drawLeg(l, true));

    // tether: four tubes from the deck, two croc-clip wires from the dome
    const tubeStart = rot(R * 0.75, -R * 0.12);
    ctx.lineCap = 'round';
    for (let t = 0; t < 4; t++) {
      ctx.strokeStyle = '#d8d4c8'; ctx.globalAlpha = 0.55; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(tubeStart[0], tubeStart[1] + t * 2);
      ctx.bezierCurveTo(tubeStart[0] + R * 0.8, gy - R * (0.05 + t * 0.06), w - R * 1.1, gy - R * (0.9 + t * 0.15), w + 4, gy - R * (1.2 + t * 0.12));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // lower body (3D printed)
    const deckTop = -R * 0.42;
    ctx.save();
    ctx.fillStyle = '#ece8dc'; ctx.strokeStyle = '#8b877b'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    let q = rot(-R * 0.86, deckTop); ctx.moveTo(q[0], q[1]);
    q = rot(R * 0.86, deckTop); ctx.lineTo(q[0], q[1]);
    q = rot(R * 0.74, 0); let q2 = rot(R * 0.9, -R * 0.12); ctx.quadraticCurveTo(q2[0], q2[1], q[0], q[1]);
    q = rot(-R * 0.74, 0); q2 = rot(0, R * 0.12); ctx.quadraticCurveTo(q2[0], q2[1], q[0], q[1]);
    q = rot(-R * 0.86, deckTop); q2 = rot(-R * 0.9, -R * 0.12); ctx.quadraticCurveTo(q2[0], q2[1], q[0], q[1]);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // ring line
    ctx.strokeStyle = '#a9a597'; ctx.beginPath(); q = rot(-R * 0.84, -R * 0.26); ctx.moveTo(q[0], q[1]); q2 = rot(0, -R * 0.18); q = rot(R * 0.84, -R * 0.26); ctx.quadraticCurveTo(q2[0], q2[1], q[0], q[1]); ctx.stroke();
    ctx.restore();

    // dome: knitted fabric over foam, squashes when squeezed
    const rx = R * 0.92 * (1 + 0.14 * s), ry = R * 1.0 * (1 - 0.36 * s);
    const [dcx, dcy] = rot(0, deckTop);
    geo.dome = { x: dcx, y: dcy - ry * 0.5, rx, ry };
    ctx.save();
    ctx.translate(dcx, dcy); ctx.rotate(st.th);
    const domePath = new Path2D();
    const px = st.pressX * rx, dip = ry * 0.22 * s;
    domePath.moveTo(-rx, 0);
    domePath.bezierCurveTo(-rx, -ry * 0.75, -rx * 0.55, -ry, px - rx * 0.32, -ry + dip * 0.4);
    domePath.quadraticCurveTo(px, -ry + dip * 2.2, px + rx * 0.32, -ry + dip * 0.4);
    domePath.bezierCurveTo(rx * 0.55, -ry, rx, -ry * 0.75, rx, 0);
    domePath.closePath();
    ctx.fillStyle = '#5a2a55'; ctx.fill(domePath);
    ctx.clip(domePath);
    const band = Math.max(5, R * 0.075);
    const cols = ['#8c3a7a', '#5c4aa0', '#b0457f', '#463a7e', '#a24f9a', '#6a3768'];
    for (let y = 0, n = 0; y > -ry * 1.3; y -= band, n++) {
      ctx.strokeStyle = cols[n % cols.length]; ctx.lineWidth = band * 0.95;
      ctx.beginPath(); ctx.moveTo(-rx * 1.1, y - band / 2 + (y / ry) * 4); ctx.quadraticCurveTo(0, y - band / 2 + band * 0.6 + s * (y / ry) * -6, rx * 1.1, y - band / 2 + (y / ry) * 4); ctx.stroke();
    }
    // stitch texture
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.07; ctx.lineWidth = 1;
    for (let y = -band / 2; y > -ry * 1.2; y -= band / 2) for (let x = -rx; x < rx; x += 7) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3.5, y + 3); ctx.lineTo(x + 7, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // shading + press shadow
    let g = ctx.createRadialGradient(-rx * 0.35, -ry * 0.8, 2, 0, -ry * 0.3, rx * 1.2);
    g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = g; ctx.fillRect(-rx, -ry * 1.4, rx * 2, ry * 1.5);
    if (s > 0.01) {
      g = ctx.createRadialGradient(px, -ry + dip, 1, px, -ry + dip, rx * 0.6);
      g.addColorStop(0, `rgba(0,0,0,${0.35 * s})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(-rx, -ry * 1.4, rx * 2, ry * 1.5);
    }
    ctx.restore();
    ctx.save(); ctx.translate(dcx, dcy); ctx.rotate(st.th); ctx.strokeStyle = '#2a1428'; ctx.lineWidth = 1.4; ctx.stroke(domePath); ctx.restore();

    // croc-clip wires from opposite corners of the fabric
    const wires = [[rot(-rx * 0.86, deckTop - ry * 0.12), C.green], [rot(rx * 0.7, -ry * 0.55 + deckTop), C.yellow]];
    for (const [[x0, y0], col] of wires) {
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + R * 0.4, y0 - R * 0.6, w - R * 1.4, gy - R * 2.3, w + 4, gy - R * 1.9 - (col === C.green ? 8 : 0));
      ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#c7c2b4'; ctx.fillRect(x0 - 3, y0 - 2, 7, 4);
    }

    near.forEach(l => drawLeg(l, false));

    // chirp marks
    const since = st.simMs - st.chirpAt;
    if (st.chirpHz > 0 || since < 140) {
      const a = st.chirpHz > 0 ? 1 : 1 - since / 140, fr = st.chirpHz > 0 ? (st.chirpHz - CHIRP.START) / (CHIRP.END - CHIRP.START) : 1;
      const [ox, oy] = rot(rx * 0.7, deckTop - ry * 0.9);
      ctx.strokeStyle = C.yellow; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let n = 0; n < 3; n++) {
        ctx.globalAlpha = a * (1 - n * 0.25);
        const r0 = R * (0.18 + n * 0.16 + fr * 0.08);
        ctx.beginPath(); ctx.arc(ox, oy, r0, -1.25, -0.2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // margin labels
    if (notes && w >= 480) {
      const mono = `400 11px ${cs.getPropertyValue('--pbx-mono') || '"IBM Plex Mono",monospace'}`;
      ctx.font = mono; ctx.textAlign = 'left';
      const label = (tx, ty, lx, ly, text, col) => {
        ctx.strokeStyle = col; ctx.globalAlpha = 0.6; ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(lx, ly); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        ctx.fillStyle = col; text.split('\n').forEach((t, n) => ctx.fillText(t, lx + 4, ly + 4 + n * 13));
      };
      const d = geo.dome;
      label(d.x - d.rx * 0.6, d.y - d.ry * 0.3, 14, Math.max(44, d.y - d.ry * 1.1), 'knitted conductive fabric\nover foam = the sensor', C.purple);
      const lb = rot(-R * 0.8, -R * 0.2);
      label(lb[0], lb[1], 14, lb[1] + R * 0.25, '3D-printed body', C.dim);
      label(w - R * 0.5, gy - R * 1.45, w - 176, Math.max(40, gy - R * 2.5), 'tether: tubes and wires\nto pumps, valves, Arduino', C.dim);
      const fl = near[0];
      if (fl) { const fx = cx + fl.X * R * 0.78, fy = gy - fl.Z * R * 0.16; label(fx - 4, fy - R * 0.25, 14, gy + 20, 'silicone leg, zip-tied:\nonly the tip extends', C.dim); }
    }

    // keyboard focus target follows the dome
    const d = geo.dome;
    domeBtn.style.left = `${d.x - d.rx}px`; domeBtn.style.top = `${d.y - d.ry * 0.6}px`;
    domeBtn.style.width = `${d.rx * 2}px`; domeBtn.style.height = `${d.ry * 1.1}px`;
  }

  // ---------- drawing: LED matrix (same frame logic as the sketch) ----------
  function drawMatrix() {
    const { ctx, w, h } = fit(matrixC);
    ctx.clearRect(0, 0, w, h);
    const cols = toCols(st.value), top = st.squeezed ? 0 : 2, bottom = st.squeezed ? 7 : 5;
    const marker = clamp(toCols(SENSOR.ON), 1, 12) - 1;
    const cw = w / 12, chh = h / 8, r = Math.min(cw, chh) * 0.3;
    for (let row = 0; row < 8; row++) for (let c = 0; c < 12; c++) {
      const on = (c < cols && row >= top && row <= bottom) || (row === 0 && c === marker);
      const x = cw * (c + 0.5), y = chh * (row + 0.5);
      if (on) { ctx.shadowColor = '#ff3355'; ctx.shadowBlur = 6; ctx.fillStyle = '#ff4466'; }
      else { ctx.shadowBlur = 0; ctx.fillStyle = '#33292c'; }
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  // ---------- drawing: live plot (like squeeze_logger.py) ----------
  function drawPlot() {
    const { ctx, w, h } = fit(plotC);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#171814'; ctx.fillRect(0, 0, w, h);
    const top = 640, Y = v => h - 4 - (Math.min(v, top) / top) * (h - 10);
    const n = st.hist.length / 2, span = 400, dx = w / span;
    // squeezed shading
    ctx.fillStyle = C.pink; ctx.globalAlpha = 0.13;
    for (let i = 0; i < n; i++) if (st.hist[i * 2 + 1]) ctx.fillRect(w - (n - i) * dx, 0, dx + 0.5, h);
    ctx.globalAlpha = 1;
    const line = (v, col, txt) => {
      ctx.strokeStyle = col; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, Y(v) + 0.5); ctx.lineTo(w, Y(v) + 0.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.font = '10px "IBM Plex Mono",monospace'; ctx.fillText(txt, 6, Y(v) - 3);
    };
    line(SENSOR.ON, C.green, 'ON 150'); line(SENSOR.OFF, C.orange, 'OFF 50');
    ctx.fillStyle = C.dim; ctx.font = '10px "IBM Plex Mono",monospace'; ctx.textAlign = 'right';
    ctx.fillText('last 8 s', w - 6, 12); ctx.textAlign = 'left';
    ctx.strokeStyle = C.yellow; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < n; i++) { const x = w - (n - i) * dx, y = Y(st.hist[i * 2]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    if (st.value > top) { ctx.fillStyle = C.yellow; ctx.textAlign = 'right'; ctx.fillText(`↑ ${st.value}`, w - 6, 24); ctx.textAlign = 'left'; }
  }

  // ---------- drawing: air diagram (after the report's Fig. 2) ----------
  let dashT = 0;
  function drawAir() {
    const { ctx, w, h } = fit(airC);
    ctx.save();
    ctx.setTransform(dpr() * w / 320, 0, 0, dpr() * h / 170, 0, 0);
    ctx.clearRect(0, 0, 320, 170);
    const font = '10px "IBM Plex Mono",monospace';
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const pcol = p => p >= 0 ? mixHex(C.b, C.pink, clamp(p, 0, 1)) : mixHex(C.b, C.cyan, clamp(-p / 0.6, 0, 1));
    const box = (x, y, bw, bh, fill, stroke, text) => {
      ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, bw, bh, 4) : ctx.rect(x, y, bw, bh); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.ink; text.split('\n').forEach((t, n, a) => ctx.fillText(t, x + bw / 2, y + bh / 2 + (n - (a.length - 1) / 2) * 11));
    };
    const MI = { x: 8, y: 50, w: 138, h: 22 }, MD = { x: 174, y: 50, w: 138, h: 22 };
    // pumps
    box(8, 6, 92, 28, st.infOn ? mixHex(C.b, C.pink, 0.35) : C.b, st.infOn ? C.pink : C.line, 'inflate pump\n12 V');
    box(220, 6, 92, 28, st.defOn ? mixHex(C.b, C.cyan, 0.35) : C.b, st.defOn ? C.cyan : C.line, 'deflate pump\n5 V');
    ctx.strokeStyle = C.dim; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(54, 34); ctx.lineTo(54, 50); ctx.moveTo(266, 50); ctx.lineTo(266, 34); ctx.stroke();
    box(MI.x, MI.y, MI.w, MI.h, pcol(st.P.inf), C.pink, 'inflate manifold');
    box(MD.x, MD.y, MD.w, MD.h, pcol(st.P.def), C.cyan, 'deflate manifold');
    // valve -> manifold lines
    for (let i = 0; i < 4; i++) {
      const vx = 12 + i * 78, vcx = vx + 30;
      const ix = MI.x + 22 + i * 30, dxp = MD.x + 22 + i * 30;
      const sealedNow = st.sealed && !(st.phase === 'pumping' || st.phase === 'settling');
      for (const side of ['inf', 'def']) {
        const active = (side === 'inf') === st.valveInf[i];
        const mx = side === 'inf' ? ix : dxp;
        const flow = active && !sealedNow ? (st.P[side] - st.p[i]) : 0;
        ctx.strokeStyle = active ? (sealedNow ? C.purple : side === 'inf' ? C.pink : C.cyan) : C.line;
        ctx.lineWidth = active ? 1.8 : 1;
        ctx.setLineDash(active ? (Math.abs(flow) > 0.03 ? [5, 4] : []) : [2, 3]);
        ctx.lineDashOffset = active && Math.abs(flow) > 0.03 ? (flow > 0 ? -dashT : dashT) * 24 : 0;
        ctx.beginPath(); ctx.moveTo(mx, 72); ctx.bezierCurveTo(mx, 86, vcx + (side === 'inf' ? -8 : 8), 86, vcx + (side === 'inf' ? -8 : 8), 102); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      box(vx, 102, 60, 18, C.b, sealedNow ? C.purple : C.line, `valve ${i + 1}`);
      // leg: fill shows pressure
      const p = st.p[i];
      ctx.strokeStyle = C.dim; ctx.beginPath(); ctx.moveTo(vcx, 120); ctx.lineTo(vcx, 130); ctx.stroke();
      const lh = 22 + 12 * clamp(p, 0, 1) - 4 * clamp(-p, 0, 1);
      ctx.fillStyle = pcol(p); ctx.strokeStyle = C.dim;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(vcx - 9, 130, 18, lh, [2, 2, 9, 9]) : ctx.rect(vcx - 9, 130, 18, lh); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.dim; ctx.textAlign = 'left'; ctx.fillText(`leg ${i + 1}`, vcx + 13, 141); ctx.textAlign = 'center';
    }
    ctx.restore();
  }

  // ---------- loop ----------
  let raf = 0, last = 0, frameDt = 1 / 60, visible = true, idleFrames = 0;
  function frame(t) {
    raf = 0;
    const dtMs = last ? Math.min(100, t - last) : 16; last = t;
    frameDt = dtMs / 1000;
    st.acc += dtMs;
    while (st.acc >= SENSOR.TICK_MS) {
      st.acc -= SENSOR.TICK_MS;
      st.simMs += SENSOR.TICK_MS;
      sensorTick();
      for (let k = 0; k < 4; k++) airTick(SENSOR.TICK_MS / 4);
    }
    st.s += (st.sTarget - st.s) * (1 - Math.exp(-dtMs / 45));
    if (!st.pressing && !st.kbd) st.pressX *= Math.exp(-dtMs / 300);
    dashT = (dashT + frameDt * (reduce ? 0 : 1)) % 100;
    drawRobot(); drawMatrix(); drawPlot(); drawAir();
    valEl.textContent = st.value;
    stateEl.textContent = st.squeezed ? (st.chirpHz ? `squeezed · chirp ${st.chirpHz} Hz` : 'squeezed') : 'released';
    stateEl.classList.toggle('sq', st.squeezed);
    const stt = statusText(); if (statusEl.textContent !== stt) statusEl.textContent = stt;
    // keep running while anything moves; otherwise idle down to a slow tick for the resting noise
    const busy = st.pressing || st.kbd || st.squeezed || st.phase !== 'idle' || Math.abs(st.reading - SENSOR.REST) > 15 ||
      st.p.some(p => Math.abs(p) > 0.01) || Math.abs(st.P.inf) + Math.abs(st.P.def) > 0.01 || Math.abs(st.hv) + Math.abs(st.thv) > 0.01;
    idleFrames = busy ? 0 : idleFrames + 1;
    if (visible && !document.hidden) {
      // at rest, redraw ~8 times a second instead of 60
      if (idleFrames > 30) idleTimer = setTimeout(() => { if (!raf) raf = requestAnimationFrame(frame); }, 120);
      else raf = requestAnimationFrame(frame);
    }
  }
  let idleTimer = 0;
  function start() { clearTimeout(idleTimer); if (!raf && visible && !document.hidden) { idleFrames = 0; raf = requestAnimationFrame(frame); } }
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); else { cancelAnimationFrame(raf); raf = 0; clearTimeout(idleTimer); last = 0; } });
  io.observe(root);
  const onVis = () => { if (!document.hidden) { last = 0; start(); } };
  document.addEventListener('visibilitychange', onVis);
  layout(); start();

  return {
    play(name) { play(String(name).toUpperCase()); start(); },
    stop() { stop(); start(); },
    setSound,
    destroy() {
      cancelAnimationFrame(raf); clearTimeout(idleTimer); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      if (actx) actx.close();
      root.remove();
    },
  };
}
