/* crossover.js : "Don't fry the tweeter". A two-way speaker you can tune and push.
 *
 * For the Electronics page (home-theatre speaker build). A speaker is touch at a
 * distance: current pushes a cone, the cone pushes air, the air pushes an eardrum.
 * A crossover splits one signal in two: lows to the big woofer, highs to the small
 * tweeter. Drag the crossover and see (and optionally hear) what each driver gets.
 * Push the woofer cone yourself and watch your push travel through the air.
 *
 * REAL (textbook, not measured from Satya's build):
 *  - 4th-order Linkwitz-Riley crossover (two 2nd-order Butterworth stages per side):
 *    |LP| = 1/(1+(f/fc)^4), |HP| = (f/fc)^4/(1+(f/fc)^4). The audio uses the same filters.
 *  - Typical 2-way crossovers sit around 1.5 to 3 kHz.
 *  - Tweeters fail when fed low notes: excursion grows as frequency falls, the coil
 *    overheats or the dome bottoms out. Woofers can't follow high frequencies (breakup).
 *  - Sound in air is a longitudinal wave: air jiggles back and forth, it doesn't travel.
 *
 * ILLUSTRATIVE:
 *  - Time is slowed and wavelengths are squeezed so the waves are visible
 *    (drawn kick ~2.5 Hz, voice ~6 Hz, hats ~14 Hz; the sound is the real thing).
 *  - Driver limits (woofer ~3 kHz, tweeter ~1.6 kHz), the heat model and the
 *    coil temperatures are typical-looking numbers, not specs.
 *
 * Self-contained, no dependencies:
 *   import { mountCrossover } from './crossover.js';
 *   const xo = mountCrossover(el, { fc: 2200, sound: false, feel: false, autoplay: true });
 *   xo.play(); xo.pause(); xo.setSound(true); xo.setCrossover(1800); xo.destroy();
 * Colours and fonts come from CSS custom properties (--xo-*) with Monokai fallbacks.
 * Sound and vibration are off by default and only start from a tap.
 */

const SRC = [
  { id: 'kick',  name: 'kick',  f: 60,   show: 2.5, amp: 1.0,  col: 'orange' },
  { id: 'voice', name: 'voice', f: 1000, show: 6,   amp: 0.65, col: 'yellow' },
  { id: 'hat',   name: 'hats',  f: 8000, show: 14,  amp: 0.5,  col: 'cyan' },
];
const BPM = 100, STEP = 60 / BPM / 4;               // sixteenth notes
const PAT = {
  kick: [0, 7, 8, 10],
  hat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14],
  voice: [[2, 3, 64], [5, 2, 67], [9, 1, 69], [10, 2, 71], [13, 3, 67]],   // [step, length, midi]
};
const WOOF_LIMIT = 3000, TWEET_LIMIT = 1600;          // where each driver gives up (illustrative)
const FC_MIN = 80, FC_MAX = 12000, F_LO = 20, F_HI = 20000;
const RATE = 120, HIST = RATE * 6;                    // history buffer for waves + scope
const C_AIR = 520;                                    // drawn speed of sound, px/s

const lp4 = (f, fc) => 1 / (1 + (f / fc) ** 4);
const hp4 = (f, fc) => { const r = (f / fc) ** 4; return r / (1 + r); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtF = f => f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 0 : 1) + ' kHz' : Math.round(f) + ' Hz';

const CSS = `
.xo{--bg:var(--xo-bg,#272822);--bg2:var(--xo-bg2,#1e1f1c);--ink:var(--xo-ink,#f8f8f2);--dim:var(--xo-dim,#a8a89c);--line:var(--xo-line,#3e3d32);
--pink:var(--xo-pink,#f92672);--green:var(--xo-green,#a6e22e);--yellow:var(--xo-yellow,#e6db74);--cyan:var(--xo-cyan,#66d9ef);--orange:var(--xo-orange,#fd971f);--purple:var(--xo-purple,#ae81ff);
display:grid;gap:14px;color:var(--ink);font-family:var(--xo-sans,"IBM Plex Sans",system-ui,sans-serif);font-size:15px;line-height:1.45}
.xo *{box-sizing:border-box;min-width:0}
.xo .m{font-family:var(--xo-mono,"IBM Plex Mono",ui-monospace,monospace);font-size:12.5px}
.xo-stage{position:relative;background:var(--bg2);border:1px solid var(--line);border-radius:8px;overflow:hidden;aspect-ratio:16/8.2;min-height:260px;max-height:78svh}
.xo-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:default}
.xo-stage canvas.grab{cursor:grab}.xo-stage canvas.on{cursor:grabbing;touch-action:none}
.xo-hint{position:absolute;left:12px;top:9px;margin:0;color:var(--ink);opacity:.85;pointer-events:none;max-width:70%}
.xo-cap{position:absolute;right:12px;bottom:8px;margin:0;color:var(--dim);pointer-events:none}
.xo-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.xo-btn{font:inherit;font-family:var(--xo-mono,"IBM Plex Mono",ui-monospace,monospace);font-size:12.5px;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:4px;padding:7px 10px;min-height:36px;cursor:pointer}
.xo-btn:hover{border-color:var(--dim)}.xo-btn:focus-visible,.xo-plot:focus-visible{outline:2px solid var(--yellow);outline-offset:2px}
.xo-btn[aria-pressed="true"]{border-color:var(--green);color:var(--green)}
.xo-btn.src[aria-pressed="false"]{color:var(--dim);text-decoration:line-through}
.xo-btn.src i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:1px}
.xo-sp{flex:1}
.xo-row{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:14px}
.xo-card{background:var(--bg2);border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.xo-card header{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px}
.xo-card h4{margin:0;font-family:var(--xo-display,"Space Grotesk",sans-serif);font-size:17px;color:var(--yellow);font-weight:700}
.xo-leg b{font-weight:500;white-space:nowrap;margin-left:8px}
.xo-plot{width:100%;height:190px;display:block;touch-action:pan-y;cursor:ew-resize;border-radius:4px}
.xo-plot.on{touch-action:none}
.xo-scope{width:100%;height:150px;display:block}
.xo-say{margin:10px 0 0;min-height:3em;border-left:2px solid var(--dim);padding-left:10px;color:var(--ink)}
.xo-say.ok{border-color:var(--green)}.xo-say.warm{border-color:var(--orange)}.xo-say.bad{border-color:var(--pink)}
.xo-say button{margin-left:6px;min-height:30px;padding:4px 8px;border-color:var(--pink);color:var(--pink)}
.xo-hear{display:grid;gap:6px;margin-top:12px}
.xo-hear div{display:grid;grid-template-columns:52px 1fr 40px;gap:8px;align-items:center}
.xo-hear s{display:block;height:8px;background:var(--line);border-radius:4px;overflow:hidden;text-decoration:none}
.xo-hear s b{display:block;height:100%;border-radius:4px;transition:width .15s linear}
.xo-hear span{text-align:right;color:var(--dim)}
.xo-note{margin:10px 0 0;color:var(--dim)}
@media (max-width:760px){.xo-row{grid-template-columns:1fr}.xo-stage{aspect-ratio:1/1.02}.xo-hint{display:none}.xo-card header{flex-wrap:wrap}.xo-leg b:first-child{margin-left:0}}
@media (prefers-reduced-motion:reduce){.xo-hear s b{transition:none}}
`;

let cssDone = false;
function injectCSS() {
  if (cssDone || document.getElementById('xo-css')) return;
  const s = document.createElement('style'); s.id = 'xo-css'; s.textContent = CSS; document.head.appendChild(s); cssDone = true;
}

export function mountCrossover(el, opts = {}) {
  injectCSS();
  const o = { fc: 2200, sound: false, feel: false, autoplay: true, onChange: null, ...opts };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canBuzz = typeof navigator.vibrate === 'function';

  el.innerHTML = `
<div class="xo">
  <div class="xo-stage">
    <canvas aria-label="Cutaway of a two-way speaker: a tweeter on top, a woofer below, air between the speaker and an eardrum. Press and drag on the woofer to push its cone."></canvas>
    <p class="xo-hint m">Push the woofer with your finger. Then drag the orange crossover line.</p>
    <p class="xo-cap m">slowed down, waves squeezed</p>
  </div>
  <div class="xo-bar">
    <button class="xo-btn" data-k="play" aria-pressed="false">▶ play</button>
    <button class="xo-btn" data-k="sound" aria-pressed="false">sound: off</button>
    ${canBuzz ? '<button class="xo-btn" data-k="feel" aria-pressed="false">feel: off</button>' : ''}
    <span class="xo-sp"></span>
    ${SRC.map(s => `<button class="xo-btn src" data-src="${s.id}" aria-pressed="true"><i style="background:var(--${s.col})"></i>${s.name}</button>`).join('')}
  </div>
  <div class="xo-row">
    <div class="xo-card">
      <header><h4>The crossover</h4><span class="m xo-leg"><b style="color:var(--green)">— to woofer</b> <b style="color:var(--pink)">— to tweeter</b> <b>-- you hear</b></span></header>
      <canvas class="xo-plot" tabindex="0" role="slider" aria-label="Crossover frequency" aria-valuemin="${FC_MIN}" aria-valuemax="${FC_MAX}"></canvas>
      <p class="xo-say m" aria-live="polite"></p>
    </div>
    <div class="xo-card">
      <header><h4>Who gets what</h4><span class="m" style="color:var(--dim)">signal in, split two ways</span></header>
      <canvas class="xo-scope"></canvas>
      <div class="xo-hear m" aria-label="What reaches your ear">
        ${SRC.map(s => `<div data-h="${s.id}"><span style="text-align:left;color:var(--${s.col})">${s.name}</span><s><b style="background:var(--${s.col});width:0"></b></s><span>0%</span></div>`).join('')}
      </div>
      <p class="xo-note m">bars: how much of each part reaches your ear</p>
    </div>
  </div>
</div>`;

  const root = el.querySelector('.xo');
  const stage = root.querySelector('.xo-stage canvas');
  const plot = root.querySelector('.xo-plot');
  const scope = root.querySelector('.xo-scope');
  const sayEl = root.querySelector('.xo-say');
  const hintEl = root.querySelector('.xo-hint');
  const btn = k => root.querySelector(`[data-k="${k}"]`);
  const hearEls = Object.fromEntries(SRC.map(s => { const d = root.querySelector(`[data-h="${s.id}"]`); return [s.id, { bar: d.querySelector('b'), pct: d.querySelector('span:last-child') }]; }));

  // ---------- colours / fonts ----------
  let C = {}, MONO = '"IBM Plex Mono",monospace';
  function readColours() {
    const cs = getComputedStyle(root);
    for (const k of ['bg', 'bg2', 'ink', 'dim', 'line', 'pink', 'green', 'yellow', 'cyan', 'orange', 'purple']) C[k] = cs.getPropertyValue('--' + k).trim();
    MONO = cs.getPropertyValue('--xo-mono').trim() || MONO;
  }
  readColours();

  // ---------- state ----------
  const S = {
    fc: clamp(o.fc, FC_MIN, FC_MAX), playing: false, wantPlay: !!o.autoplay && !reduce, sound: false, feel: false,
    mute: { kick: false, voice: false, hat: false },
    heat: 0, blown: false, touched: false,
    man: { x: 0, v: 0, held: false, target: 0, who: null, lastBuzz: 0 },   // hand-pushed woofer
    smoke: [], sparks: [], flash: 0, shake: 0, events: [], nextStep: 0, stepIdx: 0,
  };
  const hw = new Float32Array(HIST), ht = new Float32Array(HIST);       // driver displacements
  const hIn = new Float32Array(HIST), hW = new Float32Array(HIST), hT = new Float32Array(HIST); // scope
  let lastK = -1;

  // sim clock: runs while visible; paused clock when stopped
  let simT = 0, lastNow = 0, raf = 0, visible = false;
  const simNow = () => simT + (raf ? (performance.now() - lastNow) / 1000 : 0);

  // ---------- signal maths ----------
  function gains(f) {
    const L = lp4(f, S.fc), H = hp4(f, S.fc);
    const wPhys = 1 / (1 + (f / WOOF_LIMIT) ** 4);
    const tPhys = hp4(f, TWEET_LIMIT);
    const exc = clamp((TWEET_LIMIT / f) ** 2, 0.7, 10);          // tweeter excursion grows below its limit
    return { L, H, wOut: L * wPhys, tOut: H * tPhys * (S.blown ? 0 : 1), tExc: H * exc, stress: H * H * Math.min((TWEET_LIMIT / f) ** 2, 120) };
  }
  // one source's drawn waveform at sim time t
  function srcWave(id, t) {
    let v = 0;
    for (let i = S.events.length - 1; i >= 0; i--) {
      const e = S.events[i]; if (e.id !== id) continue;
      const d = t - e.t; if (d < 0) continue; if (d > 1.6) break;
      if (id === 'kick') v += Math.exp(-d / 0.22) * Math.sin(2 * Math.PI * 2.5 * d);
      else if (id === 'hat') v += Math.exp(-d / 0.12) * (0.6 * Math.sin(2 * Math.PI * 14 * d) + 0.4 * Math.sin(2 * Math.PI * 19.3 * d + 1));
      else {
        const len = e.len * STEP, a = Math.min(1, d / 0.03), r = d > len ? Math.exp(-(d - len) / 0.1) : 1;
        v += a * r * Math.sin(2 * Math.PI * (6 + (e.midi - 64) * 0.25) * d + 0.3 * Math.sin(2 * Math.PI * 1.5 * d));
      }
    }
    return v;
  }

  // ---------- audio ----------
  let A = null;
  function buildAudio() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const bq = (type, f, q = Math.SQRT1_2) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const input = ctx.createGain();
    const src = Object.fromEntries(SRC.map(s => { const g = ctx.createGain(); g.gain.value = S.mute[s.id] ? 0 : 1; g.connect(input); return [s.id, g]; }));
    const lp1 = bq('lowpass', S.fc), lp2 = bq('lowpass', S.fc), wl1 = bq('lowpass', WOOF_LIMIT), wl2 = bq('lowpass', WOOF_LIMIT);
    const hp1 = bq('highpass', S.fc), hp2 = bq('highpass', S.fc), tl1 = bq('highpass', TWEET_LIMIT), tl2 = bq('highpass', TWEET_LIMIT);
    const wG = ctx.createGain(), tG = ctx.createGain(); tG.gain.value = S.blown ? 0 : 1;
    const out = ctx.createGain(); out.gain.value = 0.32;
    const comp = ctx.createDynamicsCompressor();
    input.connect(lp1); lp1.connect(lp2); lp2.connect(wl1); wl1.connect(wl2); wl2.connect(wG); wG.connect(out);
    input.connect(hp1); hp1.connect(hp2); hp2.connect(tl1); tl1.connect(tl2); tl2.connect(tG); tG.connect(out);
    out.connect(comp); comp.connect(ctx.destination);
    // your hand on the cone: cone position straight in as the signal (thumps on every push)
    const hand = ctx.createConstantSource(); hand.offset.value = 0;
    const dc = bq('highpass', 14); hand.connect(dc); dc.connect(lp1); hand.start();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return { ctx, src, lp: [lp1, lp2], hp: [hp1, hp2], tG, hand, noise };
  }
  function setAudioFc() {
    if (!A) return; const t = A.ctx.currentTime;
    for (const n of [...A.lp, ...A.hp]) n.frequency.setTargetAtTime(S.fc, t, 0.02);
  }
  const midiF = m => 440 * 2 ** ((m - 69) / 12);
  function playNote(e, at) {
    const { ctx } = A; const t = Math.max(at, ctx.currentTime);
    if (e.id === 'kick') {
      const os = ctx.createOscillator(), g = ctx.createGain();
      os.frequency.setValueAtTime(150, t); os.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      os.connect(g); g.connect(A.src.kick); os.start(t); os.stop(t + 0.45);
    } else if (e.id === 'hat') {
      const n = ctx.createBufferSource(); n.buffer = A.noise; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      n.connect(f); f.connect(g); g.connect(A.src.hat); n.start(t); n.stop(t + 0.1);
    } else {
      const len = e.len * STEP, g = ctx.createGain(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
      f1.type = f2.type = 'bandpass'; f1.frequency.value = 1000; f1.Q.value = 2; f2.frequency.value = 2500; f2.Q.value = 5;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + 0.025); g.gain.setValueAtTime(0.9, t + len); g.gain.exponentialRampToValueAtTime(0.001, t + len + 0.14);
      for (const det of [-7, 7]) { const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.value = midiF(e.midi); os.detune.value = det; os.connect(f1); os.connect(f2); os.start(t); os.stop(t + len + 0.16); }
      f1.connect(g); f2.connect(g); g.connect(A.src.voice);
    }
  }
  function pop() {   // the tweeter dies
    if (!A || !S.sound) return; const { ctx } = A, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = A.noise; const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    n.connect(g); g.connect(ctx.destination); n.start(t); n.stop(t + 0.4);
    A.tG.gain.setTargetAtTime(0, t, 0.01);
  }
  function buzz(p) { if (S.feel && canBuzz) try { navigator.vibrate(p); } catch (_) {} }

  // ---------- sequencer (look-ahead, shared by visuals and audio) ----------
  function schedule() {
    if (!S.playing) return;
    const now = simNow();
    while (S.nextStep < now + 0.12) {
      const st = S.stepIdx % 16, t = S.nextStep;
      const add = e => {
        S.events.push(e);
        if (S.mute[e.id]) return;
        if (S.sound && A && A.ctx.state === 'running') playNote(e, A.ctx.currentTime + (t - now));
        if (e.id === 'kick' && S.feel) setTimeout(() => buzz(28), Math.max(0, (t - now) * 1000));
      };
      if (PAT.kick.includes(st)) add({ id: 'kick', t });
      if (PAT.hat.includes(st)) add({ id: 'hat', t });
      for (const [s, len, midi] of PAT.voice) if (s === st) add({ id: 'voice', t, len, midi });
      S.stepIdx++; S.nextStep += STEP;
    }
    while (S.events.length && S.events[0].t < now - 6) S.events.shift();
  }
  const seqTimer = setInterval(schedule, 25);

  // ---------- sizing ----------
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  const dims = {};
  function fit(cv, key) {
    const r = cv.getBoundingClientRect(), d = dpr();
    cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
    dims[key] = { w: r.width, h: r.height, g };
  }
  function layout() {
    fit(stage, 'st'); fit(plot, 'pl'); fit(scope, 'sc');
    const { w, h } = dims.st;
    const bx = Math.max(96, w * 0.2), x0 = Math.max(10, w * 0.03);
    const earX = w - Math.max(34, w * 0.06);
    const sp = clamp(w / 62, 11, 19);
    const G = { w, h, bx, x0, earX, yt: h * 0.27, yw: h * 0.64, rt: clamp(h * 0.065, 10, 26), rw: h * 0.2, sp, dots: [] };
    for (let x = bx + 18; x < earX - 26; x += sp) for (let y = h * 0.07; y < h * 0.95; y += sp) G.dots.push(x, y, Math.hypot(x - bx, y - G.yt), Math.hypot(x - bx, y - G.yw));
    G.dots = Float32Array.from(G.dots);
    G.earY = h * 0.47;
    G.earRt = Math.hypot(earX - bx, G.earY - G.yt); G.earRw = Math.hypot(earX - bx, G.earY - G.yw);
    dims.G = G;
    drawAll(true);
  }
  const ro = new ResizeObserver(() => layout()); ro.observe(root.querySelector('.xo-stage')); ro.observe(plot);

  // ---------- per-frame update ----------
  let heard = { kick: 0, voice: 0, hat: 0 }, X = { w: 0, t: 0 };
  function step(dt) {
    const t = simT;
    const gs = Object.fromEntries(SRC.map(s => [s.id, gains(s.f)]));
    let sin = 0, sw = 0, stw = 0, xw = 0, xt = 0, stress = 0;
    for (const s of SRC) {
      if (S.mute[s.id]) continue;
      const v = srcWave(s.id, t) * s.amp, g = gs[s.id];
      sin += v; sw += v * g.L; stw += v * g.H;
      xw += v * g.wOut; xt += v * g.tExc; stress += v * v * g.stress;
    }
    // the hand on the woofer: spring back when let go
    const m = S.man;
    if (m.held) { const nv = (m.target - m.x) / Math.max(dt, 1e-3); m.v = nv; m.x = m.target; }
    else { m.v += (-m.x * 260 - m.v * 9) * dt; m.x += m.v * dt; if (Math.abs(m.x) < 0.01 && Math.abs(m.v) < 0.05) { m.x = 0; m.v = 0; } }
    if (A && S.sound) A.hand.offset.setTargetAtTime(clamp(m.x, -1, 1) * 0.9, A.ctx.currentTime, 0.004);
    if (m.held && Math.abs(m.v) > 6 && performance.now() - m.lastBuzz > 90) { buzz(14); m.lastBuzz = performance.now(); }
    X.w = clamp(xw, -1.4, 1.4) + m.x;
    X.t = S.blown ? 0 : clamp(xt, -3.2, 3.2);
    // heat: low notes into the tweeter cook its coil
    if (!S.blown) {
      S.heat = Math.max(0, S.heat + (stress * 1.45 - S.heat * 0.45) * dt);
      if (S.heat >= 1) blow();
    } else S.heat = Math.max(0, S.heat - 0.25 * dt);
    // record history at a fixed rate
    const k = Math.floor(t * RATE);
    if (lastK < 0 || k - lastK > HIST) lastK = k - 1;
    const pj = ((lastK % HIST) + HIST) % HIST, n0 = k - lastK, p0 = [hw[pj], ht[pj], hIn[pj], hW[pj], hT[pj]];
    for (let i = lastK + 1; i <= k; i++) {   // fill between frames by linear interpolation (smooth waves)
      const j = ((i % HIST) + HIST) % HIST, f = (i - lastK) / n0;
      hw[j] = p0[0] + (X.w - p0[0]) * f; ht[j] = p0[1] + (X.t - p0[1]) * f; hIn[j] = p0[2] + (sin - p0[2]) * f; hW[j] = p0[3] + (sw - p0[3]) * f; hT[j] = p0[4] + (stw - p0[4]) * f;
    }
    lastK = k;
    // what reaches the ear (smoothed loudness of each part)
    for (const s of SRC) {
      const g = gs[s.id], target = S.mute[s.id] ? 0 : clamp(g.wOut + g.tOut, 0, 1);
      heard[s.id] += (target - heard[s.id]) * Math.min(1, dt * 8);
    }
    // effects: smoke, sparks, flash, shake
    for (const p of S.smoke) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 0.6; p.vy -= 10 * dt; p.r += 11 * dt; p.life -= dt * 0.32; }
    S.smoke = S.smoke.filter(p => p.life > 0);
    for (const p of S.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt * 1.6; }
    S.sparks = S.sparks.filter(p => p.life > 0);
    S.flash = Math.max(0, S.flash - dt * 1.3); S.shake = Math.max(0, S.shake - dt * 2.5);
    if (S.blown && !reduce && Math.random() < dt * 3 && S.smoke.length < 40 && dims.G) {   // it keeps smouldering for a bit
      const G = dims.G; if (S.heat > 0.15) S.smoke.push({ x: G.bx + 2, y: G.yt - G.rt * 0.4, vx: 4 + Math.random() * 10, vy: -8 - Math.random() * 10, r: 3, life: 0.7 });
    }
  }
  const hist = (arr, t) => { const k = Math.floor(t * RATE); if (k > lastK || lastK - k >= HIST) return 0; return arr[((k % HIST) + HIST) % HIST]; };

  function blow() {
    S.blown = true; S.heat = 1; S.flash = 1; S.shake = reduce ? 0 : 1;
    const G = dims.G;
    if (G) {
      for (let i = 0; i < 26; i++) S.smoke.push({ x: G.bx + 4, y: G.yt, vx: 6 + Math.random() * 40, vy: -10 - Math.random() * 40, r: 3 + Math.random() * 6, life: 0.8 + Math.random() * 0.4 });
      for (let i = 0; i < (reduce ? 0 : 34); i++) { const a = -Math.PI / 2 + (Math.random() - 0.3) * 2.6, v = 120 + Math.random() * 260; S.sparks.push({ x: G.bx + 4, y: G.yt, vx: Math.cos(a) * v + 60, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.6 }); }
    }
    pop(); buzz([40, 30, 90]); say(); o.onChange?.({ fc: S.fc, blown: true });
  }
  function repair() { S.blown = false; S.heat = 0; if (A) A.tG.gain.setTargetAtTime(1, A.ctx.currentTime, 0.02); say(); }

  // ---------- drawing: stage ----------
  const RGB = { w: [166, 226, 46], t: [249, 38, 114] };
  let fieldCv = null, fieldImg = null;
  function drawField(g, G, t) {
    // the air as pressure: bright where it's squeezed. Coarse grid, smoothed up.
    const cell = clamp(G.sp * 0.8, 9, 14), x0 = G.bx + 6, x1 = G.w, y0 = 0, y1 = G.h;
    const cols = Math.ceil((x1 - x0) / cell), rows = Math.ceil((y1 - y0) / cell);
    if (!fieldCv || fieldCv.width !== cols || fieldCv.height !== rows) {
      fieldCv = document.createElement('canvas'); fieldCv.width = cols; fieldCv.height = rows;
      fieldImg = fieldCv.getContext('2d').createImageData(cols, rows);
    }
    const D = fieldImg.data, lag = 5 / RATE;
    for (let j = 0; j < rows; j++) {
      const y = y0 + (j + 0.5) * cell;
      for (let i = 0; i < cols; i++) {
        const x = x0 + (i + 0.5) * cell;
        const rW = Math.hypot(x - G.bx, y - G.yw), rT = Math.hypot(x - G.bx, y - G.yt);
        const tw = t - rW / C_AIR, tt = t - rT / C_AIR;
        const pW = (hist(hw, tw) - hist(hw, tw - lag)) * 1.7 / Math.sqrt(1 + rW / 220);
        const pT = (hist(ht, tt) - hist(ht, tt - lag)) * 2.0 / Math.sqrt(1 + rT / 220);
        const aW = clamp(Math.abs(pW), 0, 1) * (pW > 0 ? 1 : 0.35), aT = clamp(Math.abs(pT), 0, 1) * (pT > 0 ? 1 : 0.35);
        const s = aW + aT + 1e-6, k = (j * cols + i) * 4;
        D[k] = (RGB.w[0] * aW + RGB.t[0] * aT) / s; D[k + 1] = (RGB.w[1] * aW + RGB.t[1] * aT) / s; D[k + 2] = (RGB.w[2] * aW + RGB.t[2] * aT) / s;
        const fade = clamp((G.earX + 20 - x) / 120, 0, 1) * clamp((x - x0) / 30, 0.4, 1);
        D[k + 3] = clamp(s, 0, 1) * 105 * fade;
      }
    }
    fieldCv.getContext('2d').putImageData(fieldImg, 0, 0);
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    // soft fade-in from the baffle and out towards the ear
    g.globalCompositeOperation = 'lighter';
    if ('filter' in g) g.filter = `blur(${(cell * 0.55).toFixed(1)}px)`;
    g.drawImage(fieldCv, x0, y0, cols * cell, rows * cell);
    if ('filter' in g) g.filter = 'none';
    g.restore();
  }

  function drawStage() {
    const G = dims.G; if (!G) return; const g = dims.st.g;
    const { w, h, bx, x0, yt, yw, rt, rw, earX, earY } = G;
    const pxW = rw * 0.09, pxT = rt * 0.09;
    const t = simT;
    g.save(); g.clearRect(0, 0, w, h);
    // backdrop: faint vignette towards the speaker
    const bg = g.createRadialGradient(bx, h * 0.5, 10, bx, h * 0.5, w * 0.9);
    bg.addColorStop(0, '#24251f'); bg.addColorStop(1, '#191a16'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (S.shake) g.translate((Math.random() - 0.5) * 7 * S.shake, (Math.random() - 0.5) * 7 * S.shake);

    drawField(g, G, t);

    // air molecules on top: they jiggle in place, they don't travel
    const d = G.dots, n = d.length;
    for (let i = 0; i < n; i += 4) {
      const x = d[i], y = d[i + 1], rT = d[i + 2], rW = d[i + 3];
      const aW = hist(hw, t - rW / C_AIR) * pxW * 1.3 / Math.sqrt(1 + rW / 160);
      const aT = hist(ht, t - rT / C_AIR) * pxT * 1.2 / Math.sqrt(1 + rT / 160);
      const dx = aW * (x - bx) / rW + aT * (x - bx) / rT, dy = aW * (y - yw) / rW + aT * (y - yt) / rT;
      g.globalAlpha = clamp(0.18 + (Math.abs(aW) + Math.abs(aT)) * 0.1, 0.18, 0.7);
      g.fillStyle = C.ink; g.fillRect(x + dx - 0.8, y + dy - 0.8, 1.6, 1.6);
    }
    g.globalAlpha = 1;

    drawEar(g, G, t, pxW, pxT);
    drawCabinet(g, G);
    drawWoofer(g, G, X.w * pxW * 3.2);
    drawTweeter(g, G, X.t * pxT * 2.2);

    // labels
    const temp = Math.round(25 + S.heat * 175);
    const lx = (x0 + bx) / 2 - 6;
    label(g, 'tweeter', lx, h * 0.06 + 18, C.pink, 'center', 600);
    label(g, S.blown ? 'coil burnt out' : `coil ${temp}°C`, lx, yt + rt + 26, S.blown ? C.pink : S.heat > 0.55 ? C.orange : C.dim, 'center');
    label(g, 'woofer', lx, h * 0.94 - 10, C.green, 'center', 600);
    if (!S.touched) {
      const p = reduce ? 0.5 : (Math.sin(performance.now() / 380) + 1) / 2, px = bx - Math.min(bx - x0 - 14, rw * 0.95) * 0.2;
      g.strokeStyle = C.yellow; g.globalAlpha = 0.4 + p * 0.5; g.lineWidth = 2;
      g.beginPath(); g.arc(px, yw, 13 + p * 7, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      label(g, 'push', px, yw + 4, C.yellow, 'center', 600);
    }

    // blowout: flash, sparks, smoke
    if (S.flash > 0) {
      const R = 30 + (1 - S.flash) * w * 0.5, fl = g.createRadialGradient(bx, yt, 0, bx, yt, R);
      fl.addColorStop(0, `rgba(255,255,255,${0.9 * S.flash})`); fl.addColorStop(0.25, `rgba(253,151,31,${0.55 * S.flash})`); fl.addColorStop(1, 'rgba(249,38,114,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = fl; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    }
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const p of S.sparks) {
      g.strokeStyle = `rgba(255,${150 + 100 * p.life | 0},60,${clamp(p.life, 0, 1)})`; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    for (const p of S.smoke) {
      const sg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      sg.addColorStop(0, `rgba(150,150,140,${0.45 * p.life})`); sg.addColorStop(1, 'rgba(150,150,140,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function metal(g, x, y, w, h) {
    const m = g.createLinearGradient(0, y, 0, y + h);
    m.addColorStop(0, '#6d6d64'); m.addColorStop(0.18, '#9a9a90'); m.addColorStop(0.35, '#4d4d46'); m.addColorStop(1, '#2a2a25');
    g.fillStyle = m; rr(g, x, y, w, h, Math.min(4, w / 3)); g.fill();
  }

  function drawCabinet(g, G) {
    const { h, bx, x0 } = G, top = h * 0.05, ht = h * 0.9;
    const cg = g.createLinearGradient(x0, 0, bx, 0);
    cg.addColorStop(0, '#1b1c18'); cg.addColorStop(1, '#2b2c26');
    g.fillStyle = cg; rr(g, x0, top, bx - x0, ht, 8); g.fill();
    // acoustic foam lining, faint purple wedges
    g.save(); rr(g, x0, top, bx - x0, ht, 8); g.clip();
    g.strokeStyle = 'rgba(174,129,255,.14)'; g.lineWidth = 1.2; g.beginPath();
    for (let y = top + 4; y < top + ht; y += 9) { g.moveTo(x0 + 3, y); g.lineTo(x0 + 11, y + 4.5); g.lineTo(x0 + 3, y + 9); }
    g.stroke(); g.restore();
    g.strokeStyle = '#4a4a40'; g.lineWidth = 1.5; rr(g, x0, top, bx - x0, ht, 8); g.stroke();
    // front baffle: a thick plate with a soft edge highlight
    const bf = g.createLinearGradient(bx - 7, 0, bx + 2, 0);
    bf.addColorStop(0, '#30312b'); bf.addColorStop(0.7, '#3d3e36'); bf.addColorStop(1, '#5a5a50');
    g.fillStyle = bf; g.fillRect(bx - 7, top, 9, ht);
  }

  function drawWoofer(g, G, xw) {
    const { bx, x0, yw, rw } = G;
    const dW = Math.min(bx - x0 - 14, rw * 0.95), back = bx - dW;
    const magH = rw * 0.62, magW = dW * 0.34, gapX = back + magW;
    const drive = clamp(Math.abs(xw) / (rw * 0.25), 0, 1);
    // basket (fixed frame)
    g.strokeStyle = '#55554c'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(gapX, yw - magH * 0.42); g.lineTo(bx - 4, yw - rw - 9); g.moveTo(gapX, yw + magH * 0.42); g.lineTo(bx - 4, yw + rw + 9); g.stroke();
    // magnet stack: back plate, ring magnet, top plate, pole piece
    metal(g, back, yw - magH / 2, magW * 0.28, magH);
    g.fillStyle = '#1c1c19'; rr(g, back + magW * 0.26, yw - magH * 0.44, magW * 0.5, magH * 0.88, 3); g.fill();
    metal(g, back + magW * 0.74, yw - magH / 2, magW * 0.26, magH * 0.36);
    metal(g, back + magW * 0.74, yw + magH * 0.14, magW * 0.26, magH * 0.36);
    metal(g, back + magW * 0.2, yw - magH * 0.1, magW * 1.1, magH * 0.2);
    // spider: pleats that squash and stretch with the coil
    const spX0 = gapX + dW * 0.12 + xw * 0.5;
    g.strokeStyle = 'rgba(230,219,116,.55)'; g.lineWidth = 1.2;
    for (const sg of [-1, 1]) {
      g.beginPath(); const yA = yw + sg * rw * 0.13, yB = yw + sg * rw * 0.42;
      for (let i = 0; i <= 6; i++) { const yy = yA + (yB - yA) * i / 6, xx = spX0 + (i % 2 ? 4 : -4) - xw * 0.5 * (i / 6); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
      g.stroke();
    }
    // voice coil on its former, glowing with the current through it
    const cx = gapX - dW * 0.04 + xw, cw = dW * 0.22, ch = rw * 0.26;
    if (drive > 0.05) { g.shadowColor = C.orange; g.shadowBlur = 18 * drive; }
    const cu = g.createLinearGradient(0, yw - ch / 2, 0, yw + ch / 2);
    cu.addColorStop(0, '#ffb35c'); cu.addColorStop(0.5, '#c86a14'); cu.addColorStop(1, '#ffb35c');
    g.fillStyle = cu; g.fillRect(cx, yw - ch / 2, cw, ch);
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
    for (let x = cx + 2; x < cx + cw; x += 3) { g.beginPath(); g.moveTo(x, yw - ch / 2); g.lineTo(x, yw + ch / 2); g.stroke(); }
    // cone: a gently curved paper cone, lit from above
    const nx = cx + cw, rimX = bx - 6 + xw;
    const cone = g.createLinearGradient(0, yw - rw, 0, yw + rw);
    cone.addColorStop(0, '#3e4a1e'); cone.addColorStop(0.45, '#1f2611'); cone.addColorStop(1, '#2d3816');
    g.fillStyle = cone;
    g.beginPath(); g.moveTo(nx, yw - ch * 0.5);
    g.quadraticCurveTo(nx + (rimX - nx) * 0.55, yw - rw * 0.42, rimX, yw - rw);
    g.lineTo(rimX + 3, yw - rw); g.lineTo(rimX + 3, yw + rw); g.lineTo(rimX, yw + rw);
    g.quadraticCurveTo(nx + (rimX - nx) * 0.55, yw + rw * 0.42, nx, yw + ch * 0.5); g.closePath(); g.fill();
    g.shadowColor = C.green; g.shadowBlur = 6 + drive * 16;
    g.strokeStyle = C.green; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(nx, yw - ch * 0.5); g.quadraticCurveTo(nx + (rimX - nx) * 0.55, yw - rw * 0.42, rimX, yw - rw);
    g.moveTo(nx, yw + ch * 0.5); g.quadraticCurveTo(nx + (rimX - nx) * 0.55, yw + rw * 0.42, rimX, yw + rw); g.stroke();
    g.shadowBlur = 0;
    // dust cap
    const dc = g.createRadialGradient(nx + 2, yw - ch * 0.2, 1, nx, yw, ch * 0.7);
    dc.addColorStop(0, '#d9f28a'); dc.addColorStop(1, '#5c7a1a');
    g.fillStyle = dc; g.beginPath(); g.moveTo(nx, yw - ch * 0.5); g.quadraticCurveTo(nx + ch * 0.75, yw, nx, yw + ch * 0.5); g.closePath(); g.fill();
    // surround: a rubber half-roll between the cone and the frame
    for (const sg of [-1, 1]) {
      const yR = yw + sg * rw, yF = yw + sg * (rw + 10);
      g.strokeStyle = '#121310'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(rimX + 1, yR); g.bezierCurveTo(rimX + 9, yR + sg * 1, bx + 7 + xw * 0.4, yF - sg * 2, bx - 3, yF); g.stroke();
      g.strokeStyle = 'rgba(248,248,242,.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(rimX + 1, yR - sg * 1.5); g.bezierCurveTo(rimX + 8, yR - sg * 0.5, bx + 6 + xw * 0.4, yF - sg * 3.5, bx - 3, yF - sg * 1.5); g.stroke();
    }
    g.lineCap = 'butt';
  }

  function drawTweeter(g, G, xt) {
    const { bx, yt, rt } = G;
    const hot = S.blown ? 0 : clamp(S.heat, 0, 1);
    if (hot > 0.3 && !reduce) xt += (Math.random() - 0.5) * hot * 3;
    // magnet + faceplate waveguide (fixed)
    metal(g, bx - rt * 1.9, yt - rt * 0.85, rt * 1.0, rt * 1.7);
    metal(g, bx - rt * 0.95, yt - rt * 0.5, rt * 0.6, rt * 1.0);
    g.fillStyle = '#2f302a'; g.beginPath();
    g.moveTo(bx - 6, yt - rt * 1.9); g.quadraticCurveTo(bx - 2, yt - rt * 1.1, bx - 4, yt - rt * 1.05); g.lineTo(bx - 4, yt + rt * 1.05);
    g.quadraticCurveTo(bx - 2, yt + rt * 1.1, bx - 6, yt + rt * 1.9); g.lineTo(bx + 4, yt + rt * 1.9); g.quadraticCurveTo(bx + 3, yt + rt * 1.2, bx + 1, yt + rt * 1.05);
    g.lineTo(bx + 1, yt - rt * 1.05); g.quadraticCurveTo(bx + 3, yt - rt * 1.2, bx + 4, yt - rt * 1.9); g.closePath(); g.fill();
    // heat halo
    if (hot > 0.05) {
      const R = rt * (2 + hot * 3), hg = g.createRadialGradient(bx, yt, rt * 0.3, bx, yt, R);
      hg.addColorStop(0, `rgba(253,151,31,${0.55 * hot})`); hg.addColorStop(0.5, `rgba(249,38,114,${0.25 * hot})`); hg.addColorStop(1, 'rgba(249,38,114,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = hg; g.beginPath(); g.arc(bx, yt, R, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over';
      // heat shimmer above it
      if (hot > 0.4) {
        g.strokeStyle = `rgba(253,151,31,${(hot - 0.4) * 0.9})`; g.lineWidth = 1.3;
        const ph = performance.now() / 160;
        for (let k = 0; k < 3; k++) { g.beginPath(); const sx = bx - rt * 0.6 + k * rt * 0.6; for (let y = 0; y < rt * 2.2; y += 3) { const xx = sx + Math.sin(ph + y * 0.25 + k) * 2.5; y ? g.lineTo(xx, yt - rt * 1.4 - y) : g.moveTo(xx, yt - rt * 1.4 - y); } g.stroke(); }
      }
    }
    // coil (glows with heat)
    g.fillStyle = S.blown ? '#2a1a12' : hot > 0.4 ? `rgb(255,${200 - hot * 120 | 0},${120 - hot * 100 | 0})` : '#c86a14';
    if (hot > 0.3) { g.shadowColor = C.orange; g.shadowBlur = 20 * hot; }
    g.fillRect(bx - rt * 0.4 + xt * 0.6, yt - rt * 0.55, rt * 0.32, rt * 1.1);
    g.shadowBlur = 0;
    // silk dome
    const dg = g.createRadialGradient(bx + rt * 0.2 + xt, yt - rt * 0.35, 1, bx + xt, yt, rt * 1.1);
    if (S.blown) { dg.addColorStop(0, '#3a3530'); dg.addColorStop(1, '#0e0d0c'); }
    else { dg.addColorStop(0, hot > 0.5 ? '#fff1d6' : '#ffd1e3'); dg.addColorStop(0.45, hot > 0.5 ? '#fd971f' : '#f92672'); dg.addColorStop(1, '#5a0d2b'); }
    g.fillStyle = dg;
    if (!S.blown) { g.shadowColor = hot > 0.5 ? C.orange : C.pink; g.shadowBlur = 8 + hot * 20; }
    g.beginPath(); g.moveTo(bx - 1 + xt, yt - rt); g.bezierCurveTo(bx + rt * 0.75 + xt, yt - rt * 0.8, bx + rt * 0.75 + xt, yt + rt * 0.8, bx - 1 + xt, yt + rt); g.closePath(); g.fill();
    g.shadowBlur = 0;
    if (S.blown) {   // torn, charred dome
      g.strokeStyle = 'rgba(253,151,31,.7)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(bx + 1, yt - rt * 0.7); g.lineTo(bx + rt * 0.35, yt - rt * 0.2); g.lineTo(bx + rt * 0.1, yt + rt * 0.1); g.lineTo(bx + rt * 0.4, yt + rt * 0.55); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(bx + rt * 0.25, yt, rt * 0.22, 0, Math.PI * 2); g.fill();
    }
  }

  function drawEar(g, G, t, pxW, pxT) {
    const { earX, earY, h } = G;
    const eW = hist(hw, t - G.earRw / C_AIR) * pxW / Math.sqrt(1 + G.earRw / 160), eT = hist(ht, t - G.earRt / C_AIR) * pxT / Math.sqrt(1 + G.earRt / 160);
    const ed = clamp((eW + eT) * 4.5, -18, 18), eh = clamp(h * 0.11, 16, 40), act = clamp(Math.abs(ed) / 10, 0, 1);
    // ear canal: a funnel that narrows to the drum
    const cg = g.createLinearGradient(earX - 60, 0, earX + 10, 0);
    cg.addColorStop(0, 'rgba(102,217,239,0)'); cg.addColorStop(1, 'rgba(102,217,239,.10)');
    g.fillStyle = cg; g.beginPath();
    g.moveTo(earX - 60, earY - eh * 2.1); g.quadraticCurveTo(earX - 26, earY - eh * 1.1, earX + 2, earY - eh - 4);
    g.lineTo(earX + 2, earY + eh + 4); g.quadraticCurveTo(earX - 26, earY + eh * 1.1, earX - 60, earY + eh * 2.1); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(102,217,239,.35)'; g.lineWidth = 1.5; g.beginPath();
    g.moveTo(earX - 60, earY - eh * 2.1); g.quadraticCurveTo(earX - 26, earY - eh * 1.1, earX + 2, earY - eh - 4);
    g.moveTo(earX - 60, earY + eh * 2.1); g.quadraticCurveTo(earX - 26, earY + eh * 1.1, earX + 2, earY + eh + 4); g.stroke();
    // the drum
    g.shadowColor = C.cyan; g.shadowBlur = 6 + act * 18;
    g.strokeStyle = C.cyan; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(earX, earY - eh); g.quadraticCurveTo(earX + ed, earY, earX, earY + eh); g.stroke();
    g.shadowBlur = 0; g.lineCap = 'butt';
    label(g, 'your eardrum', earX - 4, earY + eh * 2.1 + 16, C.cyan, 'right', 600);
  }
  function label(g, s, x, y, col, align = 'left', wt = 500) { g.font = `${wt} 11px ${MONO}`; g.fillStyle = col; g.textAlign = align; g.fillText(s, x, y); g.textAlign = 'left'; }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------- drawing: crossover plot ----------
  const PL = { l: 10, r: 10, t: 26, b: 22 };
  const fx = f => { const { w } = dims.pl; return PL.l + (Math.log10(f / F_LO) / Math.log10(F_HI / F_LO)) * (w - PL.l - PL.r); };
  const xf = x => { const { w } = dims.pl; return F_LO * (F_HI / F_LO) ** clamp((x - PL.l) / (w - PL.l - PL.r), 0, 1); };
  function drawPlot() {
    const { w, h, g } = dims.pl || {}; if (!w) return;
    const y = v => PL.t + (1 - v / 1.1) * (h - PL.t - PL.b);
    g.clearRect(0, 0, w, h); g.fillStyle = '#191a17'; g.fillRect(0, 0, w, h);
    // sweet spot
    g.fillStyle = 'rgba(166,226,46,.07)'; g.fillRect(fx(1500), PL.t, fx(3000) - fx(1500), h - PL.t - PL.b);
    label(g, 'sweet', (fx(1500) + fx(3000)) / 2, h - PL.b - 6, 'rgba(166,226,46,.55)', 'center');
    // grid
    g.strokeStyle = C.line; g.lineWidth = 1;
    for (const f of [100, 1000, 10000]) { g.beginPath(); g.moveTo(fx(f), PL.t); g.lineTo(fx(f), h - PL.b); g.stroke(); label(g, fmtF(f), fx(f), h - 6, C.dim, 'center'); }
    // sources
    for (const s of SRC) {
      g.globalAlpha = S.mute[s.id] ? 0.3 : 1; g.strokeStyle = C[s.col]; g.setLineDash([2, 3]);
      g.beginPath(); g.moveTo(fx(s.f), PL.t + 4); g.lineTo(fx(s.f), h - PL.b); g.stroke(); g.setLineDash([]);
      g.fillStyle = C[s.col]; g.beginPath(); g.arc(fx(s.f), y(heard[s.id]), 4, 0, Math.PI * 2); g.fill();
      label(g, s.name, fx(s.f) + 5, PL.t + 10, C[s.col]);
      g.globalAlpha = 1;
    }
    const curve = (fn, col, dash = [], lw = 2) => {
      g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash); g.beginPath();
      for (let x = PL.l; x <= w - PL.r; x += 2) { const v = fn(xf(x)); x === PL.l ? g.moveTo(x, y(v)) : g.lineTo(x, y(v)); }
      g.stroke(); g.setLineDash([]);
    };
    curve(f => lp4(f, S.fc), C.green);
    curve(f => hp4(f, S.fc), S.blown ? C.dim : C.pink);
    curve(f => { const gg = gains(f); return clamp(gg.wOut + gg.tOut, 0, 1.1); }, C.ink, [5, 4], 1.5);
    // handle
    const hx = fx(S.fc);
    g.strokeStyle = C.orange; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hx, 14); g.lineTo(hx, h - PL.b); g.stroke();
    g.fillStyle = C.orange; g.beginPath(); g.arc(hx, 14, 7, 0, Math.PI * 2); g.fill();
    const lab = fmtF(S.fc); g.font = `500 12px ${MONO}`; const tw = g.measureText(lab).width;
    const lx = clamp(hx + 12, 4, w - tw - 6); label(g, lab, lx, 18, C.orange);
  }

  // ---------- drawing: scope ----------
  function drawScope() {
    const { w, h, g } = dims.sc || {}; if (!w) return;
    g.clearRect(0, 0, w, h); g.fillStyle = '#191a17'; g.fillRect(0, 0, w, h);
    const lanes = [[hIn, 'in', C.ink], [hW, 'woofer', C.green], [hT, 'tweeter', S.blown ? C.dim : C.pink]];
    const lh = h / 3, N = Math.floor(2.4 * RATE), lx = 62;
    lanes.forEach(([arr, name, col], i) => {
      const cy = lh * i + lh / 2;
      g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(lx, cy); g.lineTo(w, cy); g.stroke();
      label(g, name, 6, cy + 4, col);
      g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
      for (let j = 0; j < N; j++) {
        const k = lastK - (N - 1 - j); const v = k < 0 || lastK - k >= HIST ? 0 : arr[((k % HIST) + HIST) % HIST];
        const x = lx + (j / (N - 1)) * (w - lx - 4), yy = cy - clamp(v, -1.5, 1.5) * lh * 0.3;
        j ? g.lineTo(x, yy) : g.moveTo(x, yy);
      }
      g.stroke();
    });
  }

  function drawHear() {
    if (!raf) for (const s of SRC) { const g = gains(s.f); heard[s.id] = S.mute[s.id] ? 0 : clamp(g.wOut + g.tOut, 0, 1); }
    for (const s of SRC) {
      const v = Math.round(heard[s.id] * 100), e = hearEls[s.id];
      if (e.v !== v) { e.v = v; e.bar.style.width = v + '%'; e.pct.textContent = v + '%'; }
    }
  }

  let lastSay = '';
  function say() {
    let cls = '', txt = '';
    const f = S.fc;
    if (S.blown) { cls = 'bad'; txt = 'Pop. Low notes went into the tweeter, its coil cooked, and now the highs are gone.'; }
    else if (S.heat > 0.55) { cls = 'bad'; txt = 'The tweeter is overheating. It\'s being fed notes far too low for it, and it can\'t move far enough to play them.'; }
    else if (f < 1200) { cls = 'warm'; txt = 'The tweeter is getting notes lower than it\'s built for. Play the beat and watch its coil temperature.'; }
    else if (f <= 4500) { cls = 'ok'; txt = 'Sweet spot. Each driver plays only what it\'s built for, and every part of the beat reaches you. Most 2-way speakers cross over around here.'; }
    else { cls = 'warm'; txt = 'The woofer is being asked for the hi-hats. Its cone is too heavy to move that fast, so they go missing.'; }
    const key = cls + txt;
    if (key === lastSay) return; lastSay = key;
    sayEl.className = 'xo-say m ' + cls; sayEl.textContent = txt;
    if (S.blown) { const b = document.createElement('button'); b.className = 'xo-btn'; b.textContent = 'fit a new tweeter'; b.onclick = repair; sayEl.appendChild(b); }
  }

  function drawAll() { drawStage(); drawPlot(); drawScope(); drawHear(); say(); }

  // ---------- loop ----------
  function frame(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now; simT += dt;
    step(dt); drawAll();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (raf) return; lastNow = performance.now(); raf = requestAnimationFrame(frame); if (S.wantPlay) setPlaying(true, false); }
  function stop() { if (!raf) return; cancelAnimationFrame(raf); raf = 0; if (S.playing) { setPlaying(false, false); } }
  const io = new IntersectionObserver(es => { for (const e of es) { visible = e.isIntersecting; visible ? start() : stop(); } }, { threshold: 0.05 });
  io.observe(root);

  // ---------- controls ----------
  function setPlaying(on, user = true) {
    if (on === S.playing) return;
    S.playing = on; if (user) S.wantPlay = on;
    if (on) { S.nextStep = simNow() + 0.06; S.stepIdx = 0; schedule(); }
    const b = btn('play'); b.textContent = on ? '❚❚ pause' : '▶ play'; b.setAttribute('aria-pressed', String(on));
  }
  async function setSound(on) {
    S.sound = !!on;
    if (on) { if (!A) A = buildAudio(); setAudioFc(); for (const s of SRC) A.src[s.id].gain.value = S.mute[s.id] ? 0 : 1; A.tG.gain.value = S.blown ? 0 : 1; await A.ctx.resume(); }
    else if (A) await A.ctx.suspend();
    const b = btn('sound'); b.textContent = 'sound: ' + (on ? 'on' : 'off'); b.setAttribute('aria-pressed', String(!!on));
  }
  function setFeel(on) {
    S.feel = !!on && canBuzz; const b = btn('feel'); if (!b) return;
    b.textContent = 'feel: ' + (S.feel ? 'on' : 'off'); b.setAttribute('aria-pressed', String(S.feel)); if (S.feel) buzz(20);
  }
  function setCrossover(f) {
    S.fc = clamp(f, FC_MIN, FC_MAX); setAudioFc();
    plot.setAttribute('aria-valuenow', String(Math.round(S.fc))); plot.setAttribute('aria-valuetext', fmtF(S.fc));
    if (!raf) drawAll(); o.onChange?.({ fc: S.fc, blown: S.blown });
  }
  const onClick = e => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
    const k = b.dataset.k;
    if (k === 'play') { setPlaying(!S.playing); if (!raf) start(); }
    else if (k === 'sound') setSound(!S.sound);
    else if (k === 'feel') setFeel(!S.feel);
    else if (b.dataset.src) {
      const id = b.dataset.src; S.mute[id] = !S.mute[id]; b.setAttribute('aria-pressed', String(!S.mute[id])); if (!raf) drawAll();
      if (A) A.src[id].gain.setTargetAtTime(S.mute[id] ? 0 : 1, A.ctx.currentTime, 0.02);
    }
  };
  root.addEventListener('click', onClick);

  // plot drag + keys
  let plotId = null;
  plot.addEventListener('pointerdown', e => { plotId = e.pointerId; plot.setPointerCapture(e.pointerId); plot.classList.add('on'); setCrossover(xf(e.offsetX)); e.preventDefault(); });
  plot.addEventListener('pointermove', e => { if (e.pointerId === plotId) setCrossover(xf(e.offsetX)); });
  const plotUp = e => { if (e.pointerId === plotId) { plotId = null; plot.classList.remove('on'); } };
  plot.addEventListener('pointerup', plotUp); plot.addEventListener('pointercancel', plotUp);
  plot.addEventListener('keydown', e => {
    const m = { ArrowLeft: 1 / 1.06, ArrowDown: 1 / 1.06, ArrowRight: 1.06, ArrowUp: 1.06, PageDown: 1 / 1.4, PageUp: 1.4 }[e.key];
    if (m) { setCrossover(S.fc * m); e.preventDefault(); }
    else if (e.key === 'Home') { setCrossover(FC_MIN); e.preventDefault(); } else if (e.key === 'End') { setCrossover(FC_MAX); e.preventDefault(); }
  });

  // pushing the woofer (and poking the tweeter)
  function hit(x, y) {
    const G = dims.G; if (!G) return null;
    if (x < G.bx + 40 && Math.abs(y - G.yw) < G.rw * 1.15) return 'w';
    return null;
  }
  let stId = null, sx = 0;
  stage.addEventListener('pointerdown', e => {
    if (!hit(e.offsetX, e.offsetY)) return;
    stId = e.pointerId; stage.setPointerCapture(e.pointerId); stage.classList.add('on'); sx = e.offsetX;
    S.man.held = true; S.man.target = 0.9; S.touched = true; hintEl.style.opacity = '.45'; e.preventDefault();
    if (!raf) start();
  });
  stage.addEventListener('pointermove', e => {
    if (e.pointerId === stId) { S.man.target = clamp(0.9 + (e.offsetX - sx) / 22, -1.3, 1.3); return; }
    stage.classList.toggle('grab', !!hit(e.offsetX, e.offsetY));
  });
  const stUp = e => { if (e.pointerId !== stId) return; stId = null; stage.classList.remove('on'); S.man.held = false; };
  stage.addEventListener('pointerup', stUp); stage.addEventListener('pointercancel', stUp);

  const onScheme = () => { readColours(); if (!raf) drawAll(); };
  const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener?.('change', onScheme);

  setCrossover(S.fc); if (o.sound) setSound(true); if (o.feel) setFeel(true);
  layout();

  return {
    play: () => { setPlaying(true); start(); },
    pause: () => setPlaying(false),
    setSound, setFeel, setCrossover,
    get state() { return { fc: S.fc, blown: S.blown, heat: S.heat, playing: S.playing }; },
    destroy() {
      stop(); clearInterval(seqTimer); io.disconnect(); ro.disconnect(); mq.removeEventListener?.('change', onScheme);
      root.removeEventListener('click', onClick); if (A) A.ctx.close(); el.innerHTML = '';
    },
  };
}
