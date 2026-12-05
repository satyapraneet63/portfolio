// painting.js: pull the real colours out of a painting, and (only when real
// progress photos are supplied) scrape back through them.
// No dependencies. mountPainting(el, opts) -> { reset, setLayer, setTool, destroy, setMotion }
//
// opts:
//   src          photo of the finished painting (required)
//   alt          text description of the painting
//   swatches     palette size, default 10
//   finishLabel  name of the finished layer, default 'finished'
//   stages       optional, up to 3 REAL progress photos, newest first:
//                [{ src, label }]. Each must be shot from the same spot and
//                cropped to line up with src. Without them there is no knife,
//                no slider and no layers: the painting is only ever shown as photographed.
//   radius       knife radius as a fraction of the painting width, default 0.045
//   sound        start with sound on, default false
//
// Nothing here generates or repaints artwork. The palette is measured from the
// photo's own pixels; the dropper only dims what is not the chosen colour.

const CSS = `
.pnt{--bg:#272822;--bg2:#1e1f1c;--ink:#f8f8f2;--dim:#a8a89c;--pink:#f92672;--green:#a6e22e;--yellow:#e6db74;--cyan:#66d9ef;--orange:#fd971f;--purple:#ae81ff;--line:#3e3d32;
 color:var(--ink);font:15px/1.5 "IBM Plex Sans",system-ui,sans-serif;margin:0}
.pnt *{box-sizing:border-box}
.pnt [hidden]{display:none!important}
.pnt .mono{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:13px}
.pnt-bar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:0 0 10px}
.pnt-tools{display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:3px;background:var(--bg2)}
.pnt-tools button,.pnt-btn{font:500 13px "IBM Plex Mono",monospace;color:var(--dim);background:none;border:0;border-radius:999px;padding:7px 13px;cursor:pointer;min-height:36px}
.pnt-tools button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.pnt-tools button[data-tool=knife][aria-pressed=true]{background:var(--pink);color:#fff}
.pnt-tools button[data-tool=dropper][aria-pressed=true]{background:var(--green);color:var(--bg)}
.pnt-btn{border:1px solid var(--line);background:var(--bg2)}
.pnt-btn:hover,.pnt-tools button:hover{color:var(--ink)}
.pnt-btn[aria-pressed=true]{color:var(--orange);border-color:var(--orange)}
.pnt :focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
.pnt-stage{position:relative;border-radius:6px;overflow:hidden;background:#111;box-shadow:0 0 0 1px var(--line),0 18px 40px -20px #000}
.pnt-stage canvas{display:block;width:100%;height:100%;touch-action:pan-y;cursor:pointer}
.pnt-stage[data-tool=knife] canvas{touch-action:none;cursor:none}
.pnt-stage[data-tool=dropper] canvas{touch-action:none;cursor:crosshair}
.pnt-cursor{position:absolute;left:0;top:0;pointer-events:none;border:1.5px solid #fff;border-radius:50%;mix-blend-mode:difference;opacity:0;transition:opacity .15s}
@media(hover:hover){.pnt-stage[data-tool=knife]:hover .pnt-cursor{opacity:.9}}
.pnt-cursor.on{opacity:.9}
.pnt-hint{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);background:#1e1f1cdd;color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:6px 14px;pointer-events:none;white-space:nowrap;transition:opacity .4s}
.pnt-hint.gone{opacity:0}
.pnt-loupe{position:absolute;width:64px;height:64px;margin:-82px 0 0 -32px;border-radius:50% 50% 50% 6px;border:3px solid #fff;box-shadow:0 6px 18px #0008;pointer-events:none;opacity:0;transform:scale(.6);transition:opacity .15s,transform .15s}
.pnt-loupe.on{opacity:1;transform:none}
.pnt-fly{position:absolute;width:22px;height:22px;border-radius:50%;border:2px solid #fff;pointer-events:none;z-index:3;transition:transform .55s cubic-bezier(.5,-0.3,.4,1),opacity .55s}
.pnt-layers{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;margin:12px 0 0}
.pnt-layers input{width:100%;accent-color:var(--orange)}
.pnt-ticks{grid-column:2;display:flex;justify-content:space-between;color:var(--dim)}
.pnt-ticks span[data-on]{color:var(--orange)}
.pnt-read{min-height:1.5em;color:var(--dim);margin:10px 0 0}
.pnt-read b{color:var(--ink);font-weight:500}
.pnt-pal{display:flex;gap:5px;margin:10px 0 0}
.pnt-pal button{flex:1 1 0;min-width:0;height:44px;border-radius:5px;border:2px solid transparent;cursor:pointer;position:relative;padding:0;transition:transform .15s,flex-grow .3s}
.pnt-pal button span{position:absolute;left:0;right:0;bottom:-19px;font:11px "IBM Plex Mono",monospace;color:var(--dim);text-align:center}
.pnt-pal button[aria-pressed=true]{border-color:#fff;transform:translateY(-4px);flex-grow:1.6}
.pnt-pal button.hit{animation:pnt-pop .5s}
@keyframes pnt-pop{40%{transform:translateY(-8px) scale(1.12)}}
.pnt-pal{padding-bottom:20px}
.pnt-note{color:var(--dim);margin:6px 0 0;font-size:13px}
@media(max-width:560px){.pnt-layers{grid-template-columns:1fr}.pnt-ticks{grid-column:1;font-size:11px}.pnt-pal button span{font-size:10px}}
@media (prefers-reduced-motion:reduce){.pnt *{transition:none!important;animation:none!important}}
`;

const VS = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;

const FS = (K) => `precision mediump float;
varying vec2 uv;
uniform sampler2D img;   // the finished painting, as photographed
uniform sampler2D dep;   // scrape depth, 0..1 = 0..3 stages
uniform sampler2D s1, s2, s3; // real progress photos, newest first (blank if none)
uniform vec3 pal[${K}];
uniform float base;      // slider, 0..maxd
uniform float maxd;      // number of real stages supplied
uniform float iso;       // isolated swatch index, -1 = none
int near(vec3 c){int b=0;float bd=9.;for(int i=0;i<${K};i++){vec3 d=c-pal[i];float e=dot(d,d);if(e<bd){bd=e;b=i;}}return b;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec3 fin=texture2D(img,uv).rgb, c=fin;
 if(maxd>.5){
  float d=clamp(max(texture2D(dep,uv).r*3.,base),0.,maxd), e=.08;
  c=mix(c,texture2D(s1,uv).rgb,smoothstep(.5-e,.5+e,d));
  if(maxd>1.5) c=mix(c,texture2D(s2,uv).rgb,smoothstep(1.5-e,1.5+e,d));
  if(maxd>2.5) c=mix(c,texture2D(s3,uv).rgb,smoothstep(2.5-e,2.5+e,d));
 }
 // dropper: dim everything that isn't this swatch, so you can see where it lives
 if(iso>-.5){ float on=float(near(fin))==iso?1.:0.; c=mix(vec3(lum(c)*.28+.05),c,on); }
 gl_FragColor=vec4(c,1.);
}`;

const hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

// k-means++ over a downsampled copy, sorted by hue
function palette(data, k) {
  const pts = [];
  for (let i = 0; i < data.length; i += 4) pts.push([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const C = [pts[Math.floor(rnd() * pts.length)].slice()];
  while (C.length < k) {
    const ds = pts.map((p) => Math.min(...C.map((c) => d2(p, c))));
    let s = ds.reduce((a, b) => a + b, 0) * rnd(), i = 0;
    while (s > ds[i]) s -= ds[i++];
    C.push(pts[Math.min(i, pts.length - 1)].slice());
  }
  let count = new Array(k).fill(0);
  for (let it = 0; it < 14; it++) {
    const sum = C.map(() => [0, 0, 0]); count = new Array(k).fill(0);
    for (const p of pts) {
      let b = 0, bd = 9; for (let j = 0; j < k; j++) { const e = d2(p, C[j]); if (e < bd) { bd = e; b = j; } }
      sum[b][0] += p[0]; sum[b][1] += p[1]; sum[b][2] += p[2]; count[b]++;
    }
    for (let j = 0; j < k; j++) if (count[j]) C[j] = sum[j].map((v) => v / count[j]);
  }
  // the photo's average colours look muddier than the paint; represent each
  // cluster by the mean of its more saturated half
  const sat = (p) => Math.max(...p) - Math.min(...p);
  const lab = pts.map((p) => { let b = 0, bd = 9; for (let j = 0; j < k; j++) { const e = d2(p, C[j]); if (e < bd) { bd = e; b = j; } } return b; });
  for (let j = 0; j < k; j++) {
    const mem = pts.filter((_, i) => lab[i] === j).sort((a, b) => sat(b) - sat(a));
    const top = mem.slice(0, Math.max(1, Math.ceil(mem.length / 2)));
    if (top.length) C[j] = [0, 1, 2].map((ch) => top.reduce((s, p) => s + p[ch], 0) / top.length);
  }
  const hue = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 0.08) return 10 + (1 - mx); // greys and near-blacks at the end
    let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return ((H * 60 + 360 + 20) % 360) / 360; };
  return C.map((c, i) => ({ c, share: count[i] / pts.length })).sort((a, b) => hue(a.c) - hue(b.c));
}

export function mountPainting(el, opts = {}) {
  const o = Object.assign({ swatches: 10, finishLabel: 'finished', stages: [], radius: 0.045, sound: false, alt: 'A painting' }, opts);
  const stages = (o.stages || []).filter((x) => x && x.src).slice(0, 3);
  const MAXD = stages.length;            // 0 = palette only
  o.layers = [o.finishLabel, ...stages.map((x, i) => x.label || `stage ${i + 1}`)];
  if (!document.getElementById('pnt-css')) { const s = document.createElement('style'); s.id = 'pnt-css'; s.textContent = CSS; document.head.appendChild(s); }
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = mqReduce.matches;
  const coarse = matchMedia('(pointer: coarse)').matches;

  el.classList.add('pnt');
  el.innerHTML = `
  <div class="pnt-bar">
    <div class="pnt-tools" role="group" aria-label="Tool">
      <button type="button" data-tool="look">look</button>
      <button type="button" data-tool="knife">palette knife</button>
      <button type="button" data-tool="dropper">dropper</button>
    </div>
    <button type="button" class="pnt-btn" data-act="repaint">repaint</button>
    <button type="button" class="pnt-btn" data-act="sound" aria-pressed="false">sound off</button>
  </div>
  <div class="pnt-stage">
    <canvas role="img" aria-label=""></canvas>
    <div class="pnt-cursor"></div>
    <div class="pnt-loupe"></div>
    <div class="pnt-hint mono"></div>
  </div>
  <div class="pnt-layers mono">
    <label for="">strip back</label>
    <input type="range" min="0" max="${MAXD || 1}" step="0.01" value="0">
    <div class="pnt-ticks"></div>
  </div>
  <p class="pnt-read mono" aria-live="polite"></p>
  <div class="pnt-pal" role="group" aria-label="Palette"></div>`;
  const $ = (s) => el.querySelector(s);
  const stage = $('.pnt-stage'), cv = $('canvas'), cur = $('.pnt-cursor'), loupe = $('.pnt-loupe'), hint = $('.pnt-hint');
  const range = $('.pnt-layers input'), ticks = $('.pnt-ticks'), read = $('.pnt-read'), palEl = $('.pnt-pal');
  const rid = 'pnt-r' + Math.random().toString(36).slice(2, 7); range.id = rid; $('.pnt-layers label').htmlFor = rid;
  cv.setAttribute('aria-label', o.alt);
  ticks.innerHTML = o.layers.map((n) => `<span>${n}</span>`).join('');

  const gl = cv.getContext('webgl', { antialias: false, preserveDrawingBuffer: false });
  if (!gl) { stage.innerHTML = `<img src="${o.src}" alt="${o.alt}" style="width:100%;display:block">`; read.textContent = 'This browser has no WebGL, so here is the plain painting.'; return { reset() {}, setLayer() {}, setTool() {}, destroy() {}, setMotion() {} }; }

  // ---------- state ----------
  const K = o.swatches;
  let DW = 200, DH = 128, depth = new Float32Array(DW * DH), dBytes = new Uint8Array(DW * DH);
  let tool = 'look', base = 0, iso = -1, swatches = [], small = null, sw = 0, sh = 0;
  let dirty = true, raf = 0, alive = true, aspect = 1.5, glReady = false;
  let prog, uni = {}, tImg, tDep;

  // ---------- GL setup ----------
  function sh_(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  prog = gl.createProgram();
  gl.attachShader(prog, sh_(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh_(gl.FRAGMENT_SHADER, FS(K)));
  gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['img', 'dep', 's1', 's2', 's3', 'pal', 'base', 'maxd', 'iso']) uni[n] = gl.getUniformLocation(prog, n);
  gl.uniform1i(uni.img, 0); gl.uniform1i(uni.dep, 1); gl.uniform1i(uni.s1, 2); gl.uniform1i(uni.s2, 3); gl.uniform1i(uni.s3, 4); gl.uniform1f(uni.maxd, MAXD);
  tImg = gl.createTexture(); tDep = gl.createTexture();
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  function texFrom(unit, source, w, h) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    return t;
  }
  for (let k = 0; k < 3; k++) texFrom(2 + k, null);
  // real progress photos, stretched to the finished photo's frame (they must already line up)
  stages.forEach((st, k) => { const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { if (alive) { texFrom(2 + k, im); mark(); } }; im.src = st.src; });

  const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
  img.onload = () => {
    if (!alive) return;
    aspect = img.naturalWidth / img.naturalHeight;
    stage.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
    DH = Math.round(DW / aspect); depth = new Float32Array(DW * DH); dBytes = new Uint8Array(DW * DH);
    texFrom(0, img);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tDep);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    // small CPU copy for the palette and the dropper
    sw = 180; sh = Math.round(sw / aspect);
    const s = document.createElement('canvas'); s.width = sw; s.height = sh;
    const sx = s.getContext('2d', { willReadFrequently: true }); sx.drawImage(img, 0, 0, sw, sh);
    small = sx.getImageData(0, 0, sw, sh).data;
    swatches = palette(stride(small, 2), K);
    gl.uniform3fv(uni.pal, new Float32Array(swatches.flatMap((s) => s.c)));
    buildPalette(); tickOn(); glReady = true; resize(); uploadDepth(); setTool(coarse ? 'look' : MAXD ? 'knife' : 'dropper'); say();
  };
  img.onerror = () => { read.textContent = `Couldn't load ${o.src}.`; };
  img.src = o.src;

  function stride(d, n) { const out = []; for (let i = 0; i < d.length; i += 4 * n) out.push(d[i], d[i + 1], d[i + 2], 255); return out; }

  function resize() {
    const r = stage.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.min(2048, Math.round(r.width * dpr)), h = Math.round(w / aspect);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    const rad = o.radius * r.width * 2; cur.style.width = cur.style.height = rad + 'px';
    dirty = true; loop();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage);

  function uploadDepth() {
    for (let i = 0; i < depth.length; i++) dBytes[i] = Math.round(Math.min(1, depth[i] / 3) * 255);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tDep);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, DW, DH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, dBytes);
  }
  function draw() {
    if (!glReady) return;
    gl.uniform1f(uni.base, base); gl.uniform1f(uni.iso, iso); gl.uniform1f(uni.t, performance.now() / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  let depthDirty = false;
  function loop() { if (raf || !alive) return; raf = requestAnimationFrame(() => { raf = 0; if (anim) anim(); if (depthDirty) { uploadDepth(); depthDirty = false; } if (dirty) { draw(); dirty = false; } if (anim) loop(); }); }
  function mark() { dirty = true; loop(); }

  // ---------- scraping ----------
  let last = null, lastLevel = new Uint8Array(0), stats = [0, 0, 0, 0], statT = 0;
  function stamp(u, v, r, amt) {
    const cx = u * DW, cy = v * DH, R = r * DW, R2 = R * R; let broke = false;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(DH - 1, Math.ceil(cy + R)); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(DW - 1, Math.ceil(cx + R)); x++) {
        const dd = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2; if (dd > R2) continue;
        const i = y * DW + x, before = depth[i];
        const f = 1 - dd / R2; depth[i] = Math.min(MAXD, before + amt * f * f);
        if (Math.floor(depth[i] + 0.5) > Math.floor(before + 0.5)) broke = true;
      }
    return broke;
  }
  function scrapeTo(u, v, e) {
    const r = o.radius * radiusScale(e);
    const press = e.pressure && e.pointerType === 'pen' ? 0.4 + e.pressure * 1.2 : 1;
    let broke = false;
    if (!last) { broke = stamp(u, v, r, 0.35 * press); }
    else {
      const du = u - last.u, dv = (v - last.v) / aspect, dist = Math.hypot(du, dv), steps = Math.max(1, Math.ceil(dist / (r * 0.25)));
      // slow, firm strokes dig deeper than quick flicks
      const speed = dist / Math.max(1, e.timeStamp - last.t) * 1000; const amt = 0.11 * press / (1 + speed * 0.9);
      for (let s = 1; s <= steps; s++) broke = stamp(last.u + (u - last.u) * s / steps, last.v + (v - last.v) * s / steps, r, amt) || broke;
      scrapeSound(speed);
    }
    last = { u, v, t: e.timeStamp };
    if (broke) buzz();
    depthDirty = true; mark(); if (e.timeStamp - statT > 160) { statT = e.timeStamp; say(); }
  }
  // fingers are wider than mice: use the contact size when the browser reports it
  function radiusScale(e) {
    if (e.pointerType === 'touch' && e.width > 1) { const r = stage.getBoundingClientRect(); return Math.max(0.8, Math.min(2.2, (e.width / r.width) / (o.radius * 2) * 1.6)); }
    return e.pointerType === 'touch' ? 1.4 : 1;
  }
  let lastBuzz = 0;
  function buzz() { const n = performance.now(); if (n - lastBuzz < 120) return; lastBuzz = n; if (navigator.vibrate && !reduce) try { navigator.vibrate(6); } catch {} if (snd) tick(); }

  // ---------- sound (off by default) ----------
  let snd = o.sound, ac = null, noise = null, ng = null, bp = null;
  function audio() {
    if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)();
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise = ac.createBufferSource(); noise.buffer = b; noise.loop = true;
    bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.value = 1800;
    ng = ac.createGain(); ng.gain.value = 0; noise.connect(bp).connect(ng).connect(ac.destination); noise.start();
  }
  function scrapeSound(speed) { if (!snd || !ac) return; const t = ac.currentTime;
    ng.gain.cancelScheduledValues(t); ng.gain.setTargetAtTime(Math.min(0.22, 0.04 + speed * 0.12), t, 0.02); ng.gain.setTargetAtTime(0, t + 0.06, 0.06);
    bp.frequency.setTargetAtTime(1200 + Math.min(3000, speed * 2500), t, 0.03); }
  function tick() { if (!ac) return; const t = ac.currentTime, os = ac.createOscillator(), g = ac.createGain();
    os.type = 'triangle'; os.frequency.setValueAtTime(520, t); os.frequency.exponentialRampToValueAtTime(220, t + 0.06);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); os.connect(g).connect(ac.destination); os.start(t); os.stop(t + 0.1); }
  function pop(f) { if (!snd || !ac) return; const t = ac.currentTime, os = ac.createOscillator(), g = ac.createGain();
    os.type = 'sine'; os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08);
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); os.connect(g).connect(ac.destination); os.start(t); os.stop(t + 0.22); }

  // ---------- dropper ----------
  function nearest(r, g, b) { let bi = 0, bd = 9; swatches.forEach((s, i) => { const e = (s.c[0] - r) ** 2 + (s.c[1] - g) ** 2 + (s.c[2] - b) ** 2; if (e < bd) { bd = e; bi = i; } }); return bi; }
  function sample(u, v) { const x = Math.min(sw - 1, Math.floor(u * sw)), y = Math.min(sh - 1, Math.floor(v * sh)), i = (y * sw + x) * 4; return [small[i] / 255, small[i + 1] / 255, small[i + 2] / 255]; }
  function pick(u, v, px, py, final) {
    if (!small) return; const c = sample(u, v);
    loupe.style.left = px + 'px'; loupe.style.top = py + 'px'; loupe.style.background = hex(c); loupe.classList.add('on');
    if (!final) return;
    const k = nearest(...c); loupe.classList.remove('on');
    const btn = palEl.children[k];
    if (!reduce) {
      const dot = document.createElement('div'); dot.className = 'pnt-fly'; dot.style.background = hex(c);
      dot.style.left = px - 11 + 'px'; dot.style.top = py - 11 + 'px'; stage.appendChild(dot);
      const sr = stage.getBoundingClientRect(), br = btn.getBoundingClientRect();
      requestAnimationFrame(() => { dot.style.transform = `translate(${br.left + br.width / 2 - sr.left - px}px,${br.top + br.height / 2 - sr.top - py}px) scale(.6)`; dot.style.opacity = '0.2'; });
      setTimeout(() => { dot.remove(); btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit'); }, 540);
    }
    setIso(k, hex(c)); pop(300 + k * 60);
  }
  function setIso(k, picked) {
    iso = iso === k && !picked ? -1 : k;
    [...palEl.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === iso))); mark(); say(picked);
  }
  function buildPalette() {
    palEl.innerHTML = '';
    swatches.forEach((s, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = hex(s.c); b.setAttribute('aria-pressed', 'false');
      b.style.flexGrow = String(0.6 + s.share * 6);
      b.setAttribute('aria-label', `${hex(s.c)}, about ${Math.round(s.share * 100)} percent of the painting`);
      b.innerHTML = `<span>${Math.round(s.share * 100)}%</span>`;
      b.onclick = () => { setIso(i); pop(300 + i * 60); };
      palEl.appendChild(b);
    });
  }

  // ---------- readout ----------
  function say(picked) {
    if (iso >= 0) { const s = swatches[iso];
      read.innerHTML = `${picked ? `picked <b>${picked}</b>, closest of the ${K} main colours is` : 'showing'} <b>${hex(s.c)}</b>: about <b>${Math.round(s.share * 100)}%</b> of the wall. Tap it again to let go.`; return; }
    stats = o.layers.map(() => 0); for (let i = 0; i < depth.length; i++) stats[Math.min(MAXD, Math.floor(Math.min(MAXD, Math.max(depth[i], base)) + 0.5))]++;
    const tot = depth.length, deep = stats.findLastIndex((n) => n / tot > 0.003);
    if (deep <= 0) { read.innerHTML = tool === 'dropper' ? `tap anywhere to pull a colour out. The photo sorts into <b>${K}</b> main colours.` : tool === 'knife' ? 'drag to scrape back to earlier stages. Slow, firm strokes dig deeper.' : MAXD ? 'pick up the palette knife or the dropper.' : `tap the wall to pick up the dropper. The photo sorts into <b>${K}</b> main colours.`; return; }
    const parts = stats.map((n, i) => i && n / tot > 0.003 ? `<b>${o.layers[i]}</b> ${Math.round(n / tot * 100)}%` : '').filter(Boolean);
    read.innerHTML = `scraped back to ${parts.join(' · ')}`;
  }

  // ---------- pointer ----------
  let down = null;
  const uvOf = (e) => { const r = cv.getBoundingClientRect(); return { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, x: e.clientX - r.left, y: e.clientY - r.top }; };
  function onDown(e) {
    if (e.button > 0) return;
    if (tool === 'look') { // first tap on the wall picks up the knife; swipes still scroll
      down = { id: e.pointerId, t: e.timeStamp, ...uvOf(e) }; return; }
    e.preventDefault(); cv.setPointerCapture(e.pointerId); down = { id: e.pointerId, ...uvOf(e) };
    if (snd) { audio(); ac.resume(); }
    hideHint();
    const p = uvOf(e);
    if (tool === 'knife') { last = null; scrapeTo(p.u, p.v, e); }
    else pick(p.u, p.v, p.x, p.y, false);
  }
  function onMove(e) {
    const p = uvOf(e);
    if (tool === 'knife') { cur.style.transform = `translate(${p.x - cur.offsetWidth / 2}px,${p.y - cur.offsetHeight / 2}px)`; if (e.pointerType !== 'mouse') cur.classList.toggle('on', !!down); }
    if (!down || down.id !== e.pointerId || tool === 'look') return;
    if (tool === 'knife') for (const ce of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) { const q = uvOf(ce); scrapeTo(q.u, q.v, ce); }
    else pick(p.u, p.v, p.x, p.y, false);
  }
  function onUp(e) {
    if (!down || down.id !== e.pointerId) return;
    const p = uvOf(e);
    if (tool === 'look') { if (Math.hypot(p.x - down.x, p.y - down.y) < 8 && e.timeStamp - down.t < 400) { setTool(MAXD ? 'knife' : 'dropper', true); if (!MAXD) pick(p.u, p.v, p.x, p.y, true); } }
    else if (tool === 'dropper' && e.type === 'pointerup') pick(p.u, p.v, p.x, p.y, true);
    else if (tool === 'dropper') loupe.classList.remove('on');
    down = null; last = null; cur.classList.remove('on');
  }
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);

  // ---------- controls ----------
  function setTool(t, viaTap) {
    tool = t; stage.dataset.tool = t;
    el.querySelectorAll('.pnt-tools button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
    if (t !== 'dropper' && iso >= 0) { iso = -1; [...palEl.children].forEach((b) => b.setAttribute('aria-pressed', 'false')); mark(); }
    showHint(t === 'look' ? `tap the wall to pick up the ${MAXD ? 'knife' : 'dropper'}` : t === 'knife' ? (viaTap ? 'knife in hand. Drag to scrape' : coarse ? 'drag to scrape' : 'click and drag to scrape') : 'tap a colour');
    say();
  }
  let hintT = 0;
  function showHint(s) { hint.textContent = s; hint.classList.remove('gone'); clearTimeout(hintT); hintT = setTimeout(hideHint, 3200); }
  function hideHint() { hint.classList.add('gone'); }
  el.querySelectorAll('.pnt-tools button').forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
  if (!MAXD) { el.querySelector('[data-tool=knife]').hidden = true; el.querySelector('.pnt-layers').hidden = true; el.querySelector('[data-act=repaint]').hidden = true; }
  const tickOn = () => [...ticks.children].forEach((t, i) => t.toggleAttribute('data-on', Math.round(base) === i));
  range.oninput = () => { base = +range.value; tickOn(); mark(); say(); };
  range.setAttribute('aria-valuetext', o.layers[0]);
  range.addEventListener('input', () => range.setAttribute('aria-valuetext', o.layers[Math.round(base)]));
  const sbtn = $('[data-act=sound]');
  const setSnd = (v) => { snd = v; sbtn.setAttribute('aria-pressed', String(v)); sbtn.textContent = v ? 'sound on' : 'sound off'; if (v) { audio(); ac.resume(); tick(); } };
  sbtn.onclick = () => setSnd(!snd);
  $('[data-act=repaint]').onclick = () => repaint();

  // repaint: a wet brush sweeps left to right and fills everything back in
  let anim = null;
  function repaint() {
    base = 0; range.value = 0; range.setAttribute('aria-valuetext', o.layers[0]); tickOn();
    if (reduce) { depth.fill(0); depthDirty = true; mark(); say(); return; }
    const start = performance.now(), from = depth.slice(), dur = 900;
    anim = () => {
      const k = Math.min(1, (performance.now() - start) / dur), front = k * (DW + 30) - 15;
      for (let y = 0; y < DH; y++) { const wob = Math.sin(y * 0.21) * 6 + Math.sin(y * 0.05) * 9;
        for (let x = 0; x < DW; x++) { const i = y * DW + x, f = Math.max(0, Math.min(1, (front + wob - x) / 12)); depth[i] = from[i] * (1 - f); } }
      depthDirty = true; dirty = true;
      if (k >= 1) { anim = null; depth.fill(0); say(); }
    };
    loop();
  }

  const onMq = () => { reduce = mqReduce.matches; }; mqReduce.addEventListener('change', onMq);
  cv.addEventListener('webglcontextlost', (e) => e.preventDefault());

  return {
    reset: repaint,
    setLayer(n) { base = Math.max(0, Math.min(MAXD, n)); range.value = base; tickOn(); mark(); say(); },
    setTool,
    setMotion(on) { reduce = !on; },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); mqReduce.removeEventListener('change', onMq); if (ac) ac.close(); el.innerHTML = ''; el.classList.remove('pnt'); },
  };
}
