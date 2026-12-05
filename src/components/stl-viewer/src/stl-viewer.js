// stl-viewer: a self-contained STL viewer module.
//
//   import { mountStlViewer } from './stl-viewer.js';
//   const viewer = mountStlViewer(element, { src: '/models/benchy.stl' });
//   ...later: viewer.dispose();
//
// Or mark up <div data-stl-viewer data-src="..."> and call autoMount().
// The only dependency is three.js (pinned in package.json, bundled into dist/).
// Styling lives in stl-viewer.css and is themed with --stlv-* custom properties.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, MeshStandardMaterial,
  DirectionalLight, HemisphereLight, GridHelper, Box3, Box3Helper, Vector3,
  Color, PMREMGenerator, PlaneGeometry, MeshBasicMaterial, CanvasTexture,
  SphereGeometry, BufferGeometry, Line, LineBasicMaterial, Raycaster, Vector2,
  SRGBColorSpace, ACESFilmicToneMapping,
} from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const DEFAULTS = {
  src: '',              // URL of the .stl file (binary or ASCII)
  preview: '',          // optional static image shown if WebGL is unavailable or loading fails
  label: '3D model',    // accessible name for the canvas
  attribution: '',      // optional credit line shown under the readout
  units: 'mm',          // STL has no units; slicers assume millimetres
  zUp: true,            // STL files from CAD/slicers are Z-up; three.js is Y-up
  color: '#d8d5c6',     // model colour (a pale filament)
  rim: '#f92672',       // rim light colour (pink accent)
  autoRotate: true,     // slow turntable until the visitor touches it
  load: 'visible',      // 'visible' = fetch when scrolled near, 'click' = wait for a tap
  maxPixelRatio: 2,     // capped lower on small/coarse-pointer screens
};

const css = (el, name, fallback) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

function niceStep(span) {
  // Grid cell size: 1, 2, 5, 10, 20, 50... aiming for ~12 cells across the footprint.
  const raw = span / 12;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

const fmt = (n) => (Number.isInteger(+n.toFixed(6)) && n < 10 ? String(Math.round(n)) : n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2));
const fmtBytes = (b) => (b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB');

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

async function fetchWithProgress(url, onProgress, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) return res.arrayBuffer();
  const reader = res.body.getReader();
  const buf = new Uint8Array(total);
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > buf.length) return new Blob([buf.slice(0, got), value]).arrayBuffer(); // compressed/odd length
    buf.set(value, got);
    got += value.length;
    onProgress(got, total);
  }
  return buf.buffer.slice(0, got);
}

export function mountStlViewer(host, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = new AbortController();

  host.classList.add('stlv');
  host.innerHTML = `
    <canvas class="stlv-canvas" role="img" aria-label="${o.label.replace(/"/g, '&quot;')}"></canvas>
    <div class="stlv-labels" aria-hidden="true"></div>
    <div class="stlv-status" role="status">
      <span class="stlv-status-text">waiting</span>
      <span class="stlv-progress"><i></i></span>
    </div>
    <button type="button" class="stlv-activate" hidden>tap to handle it</button>
    <div class="stlv-bar" role="toolbar" aria-label="Viewer controls" hidden>
      <button type="button" data-act="spin" aria-pressed="false" title="Turntable">spin</button>
      <button type="button" data-act="wire" aria-pressed="false" title="Show the mesh">mesh</button>
      <button type="button" data-act="dims" aria-pressed="false" title="Bounding box dimensions">size</button>
      <button type="button" data-act="measure" aria-pressed="false" title="Tap two points to measure">measure</button>
      <button type="button" data-act="reset" title="Reset the view">reset</button>
      <button type="button" data-act="full" aria-pressed="false" title="Expand">expand</button>
    </div>
    <div class="stlv-read" hidden></div>`;

  const $ = (s) => host.querySelector(s);
  const canvas = $('.stlv-canvas');
  const labels = $('.stlv-labels');
  const status = $('.stlv-status');
  const statusText = $('.stlv-status-text');
  const progressBar = $('.stlv-progress i');
  const bar = $('.stlv-bar');
  const read = $('.stlv-read');
  const activateBtn = $('.stlv-activate');

  const setStatus = (text, frac) => {
    status.hidden = false;
    statusText.textContent = text;
    progressBar.parentElement.hidden = frac == null;
    if (frac != null) progressBar.style.width = (frac * 100).toFixed(1) + '%';
  };

  function fallback(reason) {
    host.classList.add('stlv--fallback');
    status.hidden = false;
    if (o.preview) {
      host.innerHTML = `<img class="stlv-fallback-img" src="${o.preview}" alt="Static render of ${o.label.replace(/"/g, '&quot;')}">`;
    } else {
      setStatus(reason);
    }
  }

  if (!hasWebGL()) { fallback('3D view needs WebGL, which this browser has turned off'); return { dispose() {} }; }

  // --- state shared by the functions below ---------------------------------
  let renderer, scene, camera, controls, mesh, material, wireMesh, home, grid, shadow, boxHelper, spinTimer;
  let raf = 0, dirty = true, interacting = false, visible = false, started = false, disposed = false;
  let active = !coarse; // on phones the viewer waits for a tap so it doesn't trap page scrolling
  let measuring = false, measurePts = [], measureObjs = [];
  let dims = null, size = new Vector3(), radius = 1;
  const labelEls = new Map();

  function requestRender() { dirty = true; wake(); }
  function wake() { if (!raf && visible && renderer) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    const moved = controls.update();
    if (moved || dirty) { renderer.render(scene, camera); placeLabels(); dirty = false; }
    if (visible && (moved || interacting || controls.autoRotate)) raf = requestAnimationFrame(tick);
  }

  // --- set up three.js (only once the viewer is near the screen) -----------
  function setup() {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : o.maxPixelRatio));
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fallback('the 3D view lost its graphics context, reload to retry'); });

    scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environmentIntensity = 0.4;
    renderer.toneMappingExposure = 0.9;

    scene.add(new HemisphereLight(0xffffff, 0x272822, 0.5));
    const key = new DirectionalLight(0xfff4e0, 1.3);
    key.position.set(1, 1.6, 1.2);
    const rim = new DirectionalLight(new Color(o.rim), 3.0);
    rim.position.set(-1.2, 0.6, -1.4);
    scene.add(key, rim);

    camera = new PerspectiveCamera(35, 1, 0.1, 1000);
    controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 1.2;
    controls.autoRotate = o.autoRotate && !reduceMotion;
    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      interacting = true;
      if (controls.autoRotate) setSpin(false);
      wake();
    });
    controls.addEventListener('end', () => { interacting = false; });
    applyActive();

    new ResizeObserver(resize).observe(host);
    resize();
  }

  function applyActive() {
    host.classList.toggle('stlv--active', active);
    controls.enabled = active || !coarse;   // mouse users can always orbit
    controls.enableZoom = active;           // but the wheel only zooms after a click, so the page still scrolls
    canvas.style.touchAction = active ? 'none' : 'pan-y';
    activateBtn.hidden = active || !coarse || !mesh;
  }

  function resize() {
    if (!renderer) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestRender();
  }

  // --- load and frame the model --------------------------------------------
  async function start() {
    if (started) return;
    started = true;
    setup();
    try {
      setStatus('fetching', 0);
      const buf = await fetchWithProgress(o.src, (got, total) =>
        setStatus(`fetching ${fmtBytes(got)} / ${fmtBytes(total)}`, got / total), ac.signal);
      if (disposed) return;
      setStatus('parsing');
      await new Promise((r) => setTimeout(r, 30)); // let the status paint before the parse blocks
      const geometry = new STLLoader().parse(buf);
      if (o.zUp) geometry.rotateX(-Math.PI / 2);
      geometry.computeBoundingBox();
      const bb = geometry.boundingBox;
      const c = bb.getCenter(new Vector3());
      geometry.translate(-c.x, -bb.min.y, -c.z); // centred, sitting on the floor
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      size = geometry.boundingBox.getSize(new Vector3());
      radius = geometry.boundingSphere.radius;

      material = new MeshStandardMaterial({ color: new Color(o.color), roughness: 0.55, metalness: 0.0 });
      mesh = new Mesh(geometry, material);
      scene.add(mesh);
      addFloor();
      frame();

      const tris = geometry.attributes.position.count / 3;
      read.innerHTML =
        `<span>${tris.toLocaleString()} triangles</span>` +
        `<span>${fmt(size.x)} × ${fmt(size.z)} × ${fmt(size.y)} ${o.units}</span>` +
        `<span>grid ${fmt(grid.userData.step)} ${o.units}</span>` +
        `<span>${fmtBytes(buf.byteLength)}</span>` +
        (o.attribution ? `<span class="stlv-credit">${o.attribution}</span>` : '');
      read.hidden = false;
      bar.hidden = false;
      status.hidden = true;
      setSpin(controls.autoRotate, true);
      applyActive();
      requestRender();
    } catch (err) {
      if (disposed || err.name === 'AbortError') return;
      console.warn('[stl-viewer]', err);
      fallback(`couldn't load the model (${err.message})`);
    }
  }

  function addFloor() {
    const span = Math.max(size.x, size.z) * 2.2;
    const step = niceStep(span / 2.2 * 1.2);
    const cells = Math.ceil(span / step / 2) * 2;
    grid = new GridHelper(cells * step, cells,
      new Color(css(host, '--stlv-grid-strong', '#57564a')),
      new Color(css(host, '--stlv-grid', '#3e3d32')));
    grid.userData.step = step;
    grid.material.transparent = true;
    grid.material.opacity = 0.9;
    grid.position.y = -0.001 * radius;
    scene.add(grid);

    shadow = new Mesh(new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(size.x * 1.6, size.z * 1.6, 1);
    shadow.position.y = 0.001 * radius;
    scene.add(shadow);
  }

  function frame() {
    const target = new Vector3(0, size.y / 2, 0);
    const fov = (camera.fov * Math.PI) / 180;
    const fitH = radius / Math.sin(fov / 2);
    const fitW = radius / Math.sin(Math.atan(Math.tan(fov / 2) * camera.aspect));
    const dist = Math.max(fitH, fitW) * 1.3;
    const dir = new Vector3(1, 0.65, 1.15).normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.near = dist / 200;
    camera.far = dist * 20;
    camera.updateProjectionMatrix();
    controls.target.copy(target);
    controls.minDistance = radius * 0.4;
    controls.maxDistance = dist * 4;
    controls.maxPolarAngle = Math.PI * 0.95;
    controls.update();
    home = { pos: camera.position.clone(), target: target.clone() };
    requestRender();
  }

  // --- toolbar --------------------------------------------------------------
  const btn = (act) => bar.querySelector(`[data-act="${act}"]`);
  const press = (act, on) => btn(act).setAttribute('aria-pressed', String(on));

  // The turntable runs once on arrival, then rests so an idle page isn't redrawing 60 times a second.
  function setSpin(on, auto = false) {
    clearTimeout(spinTimer);
    controls.autoRotate = on;
    press('spin', on);
    if (on && auto) spinTimer = setTimeout(() => setSpin(false), 20000);
    wake();
  }

  function setWire(on) {
    // Dark solid underneath, pink triangle edges on top: reads as "the mesh the slicer sees".
    if (on && !wireMesh) {
      wireMesh = new Mesh(mesh.geometry, new MeshBasicMaterial({
        color: new Color(css(host, '--stlv-accent', '#f92672')), wireframe: true, transparent: true, opacity: 0.45 }));
    }
    if (on) scene.add(wireMesh); else if (wireMesh) scene.remove(wireMesh);
    material.color.set(on ? '#33342c' : o.color);
    material.polygonOffset = on;
    material.polygonOffsetFactor = 1;
    material.polygonOffsetUnits = 1;
    material.needsUpdate = true;
    press('wire', on);
    requestRender();
  }

  function setDims(on) {
    press('dims', on);
    if (!on) {
      if (boxHelper) { scene.remove(boxHelper); boxHelper.geometry.dispose(); boxHelper = null; }
      ['x', 'y', 'z'].forEach((k) => dropLabel('dim-' + k));
      dims = null;
      return requestRender();
    }
    const box = mesh.geometry.boundingBox;
    boxHelper = new Box3Helper(box, new Color(css(host, '--stlv-dim-colour', '#e6db74')));
    scene.add(boxHelper);
    const { min, max } = box;
    // Labels use the file's own axes (X, Y depth, Z height), not three.js's Y-up.
    dims = [
      ['dim-x', new Vector3((min.x + max.x) / 2, min.y, max.z), `x ${fmt(size.x)} ${o.units}`],
      ['dim-y', new Vector3(max.x, min.y, (min.z + max.z) / 2), `y ${fmt(size.z)} ${o.units}`],
      ['dim-z', new Vector3(max.x, (min.y + max.y) / 2, max.z), `z ${fmt(size.y)} ${o.units}`],
    ];
    dims.forEach(([id, pos, text]) => addLabel(id, pos, text, 'dim'));
    requestRender();
  }

  function clearMeasure() {
    measureObjs.forEach((m) => { scene.remove(m); m.geometry.dispose(); });
    measureObjs = [];
    measurePts = [];
    dropLabel('measure');
  }

  function setMeasure(on) {
    measuring = on;
    press('measure', on);
    host.classList.toggle('stlv--measuring', on);
    if (on) {
      if (!active) { active = true; applyActive(); }
      setStatus('tap two points on the model');
    } else {
      clearMeasure();
      status.hidden = true;
    }
    requestRender();
  }

  const raycaster = new Raycaster();
  const ndc = new Vector2();
  let downAt = null;

  function onPointerDown(e) { downAt = { x: e.clientX, y: e.clientY }; }
  function onPointerUp(e) {
    if (!measuring || !downAt || !mesh) return;
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return; // that was a drag
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(mesh, false)[0];
    if (!hit) return;
    if (measurePts.length === 2) clearMeasure();
    measurePts.push(hit.point.clone());
    const accent = new Color(css(host, '--stlv-accent', '#f92672'));
    const dot = new Mesh(new SphereGeometry(radius * 0.012, 12, 8),
      new MeshBasicMaterial({ color: accent, depthTest: false }));
    dot.renderOrder = 2;
    dot.position.copy(hit.point);
    scene.add(dot);
    measureObjs.push(dot);
    if (measurePts.length === 2) {
      const [a, b] = measurePts;
      const line = new Line(new BufferGeometry().setFromPoints([a, b]),
        new LineBasicMaterial({ color: accent, depthTest: false }));
      line.renderOrder = 2;
      scene.add(line);
      measureObjs.push(line);
      addLabel('measure', a.clone().lerp(b, 0.5), `${fmt(a.distanceTo(b))} ${o.units}`, 'measure');
      status.hidden = true;
    } else {
      setStatus('…and one more point');
    }
    requestRender();
  }

  function resetView() {
    if (!home) return;
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    controls.update();
    requestRender();
  }

  function setFull(on) {
    host.classList.toggle('stlv--full', on);
    document.documentElement.classList.toggle('stlv-lock', on);
    press('full', on);
    btn('full').textContent = on ? 'close' : 'expand';
    if (on && !active) { active = true; applyActive(); }
    resize();
  }

  bar.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act || !mesh) return;
    const on = btn(act).getAttribute('aria-pressed') !== 'true';
    ({ spin: () => setSpin(on), wire: () => setWire(on), dims: () => setDims(on),
       measure: () => setMeasure(on), reset: resetView, full: () => setFull(on) })[act]();
  });

  // --- HTML labels pinned to 3D points --------------------------------------
  function addLabel(id, pos, text, kind) {
    let el = labelEls.get(id);
    if (!el) { el = document.createElement('span'); labels.appendChild(el); labelEls.set(id, el); }
    el.className = 'stlv-label stlv-label--' + kind;
    el.textContent = text;
    el._pos = pos;
  }
  function dropLabel(id) { labelEls.get(id)?.remove(); labelEls.delete(id); }
  const tmp = new Vector3();
  function placeLabels() {
    if (!labelEls.size) return;
    const w = host.clientWidth, h = host.clientHeight;
    for (const el of labelEls.values()) {
      tmp.copy(el._pos).project(camera);
      el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px) translate(-50%, -50%)`;
      el.style.visibility = tmp.z < 1 ? 'visible' : 'hidden';
    }
  }

  // --- activation (phones) and lifecycle ------------------------------------
  activateBtn.addEventListener('click', () => { active = true; applyActive(); });
  function onDocPointerDown(e) {
    if (coarse && active && !host.contains(e.target) && !host.classList.contains('stlv--full')) {
      active = false;
      if (measuring) setMeasure(false);
      applyActive();
    }
  }
  function onKey(e) { if (e.key === 'Escape' && host.classList.contains('stlv--full')) setFull(false); }
  function onCanvasClick() { if (!active && !coarse) { active = true; applyActive(); } }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('click', onCanvasClick);
  document.addEventListener('pointerdown', onDocPointerDown);
  document.addEventListener('keydown', onKey);

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !started && o.load === 'visible') start();
    if (visible) requestRender();
  }, { rootMargin: '200px' });
  io.observe(host);

  if (o.load === 'click') {
    setStatus('3D model, not loaded yet');
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'stlv-load';
    go.textContent = 'load the 3D model';
    go.addEventListener('click', () => { go.remove(); start(); }, { once: true });
    status.appendChild(go);
  } else {
    setStatus('waiting');
  }

  return {
    load: start,
    resetView,
    dispose() {
      disposed = true;
      ac.abort();
      cancelAnimationFrame(raf);
      clearTimeout(spinTimer);
      if (wireMesh && !wireMesh.parent) wireMesh.material.dispose();
      io.disconnect();
      document.removeEventListener('pointerdown', onDocPointerDown);
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('stlv-lock');
      if (controls) controls.dispose();
      if (scene) scene.traverse((obj) => { obj.geometry?.dispose(); obj.material?.map?.dispose(); obj.material?.dispose?.(); });
      if (scene?.environment) scene.environment.dispose();
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
      host.innerHTML = '';
      host.className = host.className.replace(/\bstlv[\w-]*/g, '').trim();
    },
  };
}

// Mount every <div data-stl-viewer data-src="..."> on the page that isn't mounted yet.
// data-* attributes map onto the options above (data-auto-rotate="false", data-load="click", ...).
export function autoMount(root = document) {
  return [...root.querySelectorAll('[data-stl-viewer]:not(.stlv)')].map((el) => {
    const d = el.dataset;
    const opts = {};
    for (const k of Object.keys(DEFAULTS)) {
      if (d[k] == null) continue;
      opts[k] = d[k] === 'true' ? true : d[k] === 'false' ? false : isNaN(+d[k]) || d[k] === '' ? d[k] : +d[k];
    }
    return mountStlViewer(el, opts);
  });
}
