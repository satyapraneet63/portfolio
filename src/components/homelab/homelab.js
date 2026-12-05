// homelab.js — "Poke my homelab": an interactive diagram of the Raspberry Pi 5
// home server described on the Home Server page.
//
// Self-contained module: no dependencies, styles injected once, SVG + DOM.
//   import { mountHomelab } from './homelab.js';
//   const lab = mountHomelab(el, { reducedMotion: undefined });
//   lab.reset(); lab.destroy();
//
// What is real (from the Home Server page): Raspberry Pi 5, 1 TB SSD held by a
// printed standoff, printed case, Docker, Portainer, Jellyfin, Sonarr, Radarr,
// qBittorrent running through Gluetun, Audiobookshelf, symlinked media folders.
// General behaviour of those tools (Gluetun's kill switch, containers that share
// Gluetun's network losing it when Gluetun restarts, the Pi 5 having no hardware
// video encoder, throttling from ~80 °C) is how they work in general.
// Illustrative: every timing, temperature, CPU number and the exact wiring.
// No real IPs, hostnames, ports or internal addresses appear anywhere.
// Films are open movies / public domain. Nothing is recorded or sent.

const NS = 'http://www.w3.org/2000/svg';

const FILMS = [
  { t: 'Sintel', y: 2010 },
  { t: 'Big Buck Bunny', y: 2008 },
  { t: 'Night of the Living Dead', y: 1968 },
  { t: 'Nosferatu', y: 1922 },
];
const EPISODES = ['Caminandes 1: Llama Drama', 'Caminandes 2: Gran Dillama', 'Caminandes 3: Llamigos'];
const BOOK = 'The Time Machine';

const CONTAINERS = ['gluetun', 'qbittorrent', 'radarr', 'sonarr', 'jellyfin', 'audiobookshelf', 'portainer'];
const MAX_STREAMS = 4;

// ---------------------------------------------------------------- layouts
// Rects are [x, y, w, h]. Edges are point lists; `wall` marks gluetun's edge.
const LAYOUTS = {
  wide: {
    w: 960, h: 528,
    nodes: {
      internet: [20, 40, 140, 90], vpn: [20, 200, 140, 60],
      pi: [186, 16, 564, 500],
      gluetun: [206, 66, 220, 170], qbittorrent: [222, 104, 188, 74],
      radarr: [446, 66, 140, 74], sonarr: [446, 162, 140, 74],
      jellyfin: [606, 66, 128, 74], audiobookshelf: [606, 162, 128, 74],
      portainer: [206, 256, 528, 44],
      ssd: [206, 316, 528, 136],
      downloads: [222, 350, 112, 70], films: [350, 350, 112, 70], shows: [478, 350, 112, 70], books: [606, 350, 112, 70],
      temp: [206, 462, 528, 40],
      screen: [786, 130, 154, 220],
    },
    piLabel: [740, 46, 'end'],
    edges: {
      request: [[786, 246], [596, 246], [596, 103], [586, 103]],
      jellyStream: [[734, 103], [770, 103], [770, 190], [786, 190]],
      absStream: [[734, 199], [760, 199], [760, 214], [786, 214]],
      radarrSearch: [[516, 66], [516, 34], [90, 34], [90, 40]],
      sonarrSearch: [[446, 199], [436, 199], [436, 34], [90, 34], [90, 40]],
      radarrGrab: [[446, 103], [436, 103], [436, 141], [410, 141]],
      sonarrGrab: [[446, 199], [436, 199], [436, 141], [410, 141]],
      tunnel: { pts: [[222, 141], [206, 141], [194, 141], [194, 230], [160, 230]], wall: 1 },
      vpnNet: [[90, 200], [90, 130]],
      toDownloads: [[316, 178], [316, 334], [278, 334], [278, 350]],
      toFilms: [[334, 385], [350, 385]],
      toShows: [[278, 420], [278, 438], [534, 438], [534, 420]],
      filmsToJelly: [[406, 350], [406, 308], [596, 308], [596, 151], [670, 151], [670, 140]],
      showsToJelly: [[534, 350], [534, 308], [596, 308], [596, 151], [670, 151], [670, 140]],
      booksToAbs: [[662, 350], [662, 236]],
    },
  },
  tall: {
    w: 400, h: 860,
    nodes: {
      internet: [20, 14, 170, 70], vpn: [210, 14, 170, 70],
      pi: [10, 104, 380, 620],
      gluetun: [30, 136, 340, 116], qbittorrent: [46, 174, 308, 62],
      radarr: [30, 272, 162, 64], sonarr: [208, 272, 162, 64],
      jellyfin: [30, 352, 162, 64], audiobookshelf: [208, 352, 162, 64],
      portainer: [30, 432, 340, 40],
      ssd: [30, 488, 340, 176],
      downloads: [46, 520, 146, 58], films: [208, 520, 146, 58], shows: [46, 592, 146, 58], books: [208, 592, 146, 58],
      temp: [30, 676, 340, 36],
      screen: [20, 744, 360, 104],
    },
    piLabel: [380, 125, 'end'],
    edges: {
      request: [[60, 744], [60, 734], [18, 734], [18, 304], [30, 304]],
      jellyStream: [[192, 384], [200, 384], [200, 744]],
      absStream: [[370, 384], [382, 384], [382, 736], [340, 736], [340, 744]],
      radarrSearch: [[111, 272], [111, 262], [18, 262], [18, 120], [105, 120], [105, 84]],
      sonarrSearch: [[289, 272], [289, 262], [18, 262], [18, 120], [105, 120], [105, 84]],
      radarrGrab: [[111, 272], [111, 236]],
      sonarrGrab: [[289, 272], [289, 236]],
      tunnel: { pts: [[300, 174], [300, 136], [300, 84]], wall: 1 },
      vpnNet: [[210, 49], [190, 49]],
      toDownloads: [[46, 205], [24, 205], [24, 549], [46, 549]],
      toFilms: [[192, 549], [208, 549]],
      toShows: [[119, 578], [119, 592]],
      filmsToJelly: [[281, 520], [281, 480], [111, 480], [111, 416]],
      showsToJelly: [[46, 621], [24, 621], [24, 480], [111, 480], [111, 416]],
      booksToAbs: [[354, 621], [382, 621], [382, 384], [370, 384]],
    },
  },
};

// ---------------------------------------------------------------- copy
const INFO = {
  pi: { title: 'Raspberry Pi 5', kind: 'the whole lab',
    body: 'One small board in a case I printed for it. Everything inside this box runs on it as a Docker container. Going down this rabbit hole is why I got a domain and made this website.' },
  ssd: { title: '1 TB SSD', kind: 'storage',
    body: 'Holds the downloads and the library. I printed a standoff that holds it in place without putting strain on it. The folders are structured and symlinked, so each app finds what it needs.' },
  downloads: { alias: 'ssd' }, films: { alias: 'ssd' }, shows: { alias: 'ssd' }, books: { alias: 'ssd' },
  gluetun: { title: 'gluetun', kind: 'VPN client, in a container',
    body: 'qBittorrent runs through it, so all torrent traffic goes down the tunnel. If the tunnel drops, gluetun\'s firewall blocks everything. Nothing leaks out of my home connection. Try cutting it mid-download.' },
  qbittorrent: { title: 'qBittorrent', kind: 'downloader',
    body: 'Does the downloading. It has no way out except through gluetun\'s tunnel. Known gotcha: restart gluetun and qBittorrent loses the network it was borrowing, so it needs a restart too.' },
  radarr: { title: 'Radarr', kind: 'films',
    body: 'Ask it for a film. It searches for a release, hands it to qBittorrent, then files the finished download into the library.' },
  sonarr: { title: 'Sonarr', kind: 'shows',
    body: 'Radarr\'s sibling for TV. It follows shows, so a new episode gets grabbed on its own without anyone asking.' },
  jellyfin: { title: 'Jellyfin', kind: 'my own streaming service',
    body: 'Plays the library on any screen. If a screen can\'t play a file as it is, Jellyfin transcodes it on the fly. The Pi 5 has no hardware video encoder, so that is all CPU. Try three phones at once.' },
  audiobookshelf: { title: 'Audiobookshelf', kind: 'audiobooks + podcasts',
    body: 'Streams audiobooks and remembers where I stopped, on every device.' },
  portainer: { title: 'Portainer', kind: 'a GUI for the containers',
    body: 'Lets me see and restart containers without the terminal. The table under the diagram is roughly what it shows me.' },
  internet: { title: 'The internet', kind: 'indexers and peers',
    body: 'Where releases are found and downloaded from. The torrent side only ever reaches it through the VPN.' },
  vpn: { title: 'VPN server', kind: 'the far end of the tunnel',
    body: 'Run by a VPN provider somewhere else. To the rest of the internet, the downloads come from here, not from my home.' },
  screen: { title: 'Your screens', kind: 'where it all ends up',
    body: 'A TV plays most files as they are (direct play, cheap). A phone often needs them shrunk (transcode, expensive).' },
  temp: { title: 'CPU temperature', kind: 'the Pi\'s mood',
    body: 'Direct play barely warms it. Each transcode is heavy. From about 80 °C the Pi slows itself down to cool off, and streams start buffering.' },
};

const NAMES = {
  gluetun: 'gluetun', qbittorrent: 'qbittorrent', radarr: 'radarr', sonarr: 'sonarr', jellyfin: 'jellyfin',
  audiobookshelf: 'audiobookshelf', portainer: 'portainer',
};

// ---------------------------------------------------------------- styles
const CSS = `
.hl{--hl-bg:var(--bg,#272822);--hl-bg2:var(--bg2,#1e1f1c);--hl-ink:var(--ink,#F8F8F2);--hl-dim:var(--dim,#a8a89c);
--hl-line:var(--line,#3e3d32);--hl-pink:var(--pink,#F92672);--hl-green:var(--green,#A6E22E);--hl-orange:var(--orange,#FD971F);
--hl-cyan:var(--cyan,#66D9EF);--hl-yellow:var(--yellow,#E6DB74);--hl-purple:var(--purple,#AE81FF);
--hl-sans:var(--font-body,"IBM Plex Sans",system-ui,sans-serif);--hl-mono:var(--font-mono,"IBM Plex Mono",ui-monospace,monospace);
--hl-display:var(--font-display,"Space Grotesk",system-ui,sans-serif);
color:var(--hl-ink);font-family:var(--hl-sans);position:relative;-webkit-tap-highlight-color:transparent}
.hl *{box-sizing:border-box}
.hl-hint{font-family:var(--hl-mono);font-size:13px;color:var(--hl-dim);margin:0 0 8px}
.hl-hint b{color:var(--hl-pink);font-weight:500}
.hl-stage{position:relative;margin:0 auto}
.hl.is-tall .hl-stage{max-width:470px}
.hl svg{display:block;width:100%;height:auto;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.hl svg text{font-family:var(--hl-sans);fill:var(--hl-ink);pointer-events:none}
.hl svg .t-name{font-family:var(--hl-display);font-weight:600;font-size:17px}
.hl svg .t-sub{font-family:var(--hl-mono);font-size:12.5px;fill:var(--hl-dim)}
.hl svg .t-pi{font-family:var(--hl-mono);font-size:13px;fill:var(--hl-dim)}
.hl-edge{fill:none;stroke:var(--hl-line);stroke-width:2;stroke-linejoin:round;transition:stroke .3s}
.hl-edge.hot{stroke:#6b6a58}
.hl-edge.tunnel{stroke-dasharray:6 4}
.hl-edge.tunnel.down{stroke:var(--hl-pink);opacity:.55}
.hl-node{cursor:pointer;outline:none}
.hl-node rect.box{fill:var(--hl-bg2);stroke:var(--hl-line);stroke-width:2;transition:stroke .25s,fill .25s,opacity .25s}
.hl-node:hover rect.box,.hl-node:focus-visible rect.box{stroke:var(--hl-yellow)}
.hl-node.sel rect.box{stroke:var(--hl-yellow);stroke-width:2.5}
.hl-node.k-container rect.box{stroke:#55543f}
.hl-node.k-container.st-up rect.box{stroke:rgba(166,226,46,.55)}
.hl-node.st-busy rect.box{stroke:var(--hl-cyan)}
.hl-node.st-restarting rect.box,.hl-node.st-starting rect.box{stroke:var(--hl-orange);stroke-dasharray:5 4}
.hl-node.st-nonet rect.box{stroke:var(--hl-orange)}
.hl-node.st-off rect.box{opacity:.35}
.hl-node.st-off text{opacity:.4}
.hl-node.k-group rect.box{fill:rgba(102,217,239,.04)}
.hl-node.k-pi>rect.box{fill:rgba(255,255,255,.015);stroke-dasharray:2 5;stroke-width:2}
.hl-node.k-ssd>rect.box{fill:rgba(253,151,31,.04)}
.hl-node.k-folder rect.box{fill:var(--hl-bg)}
.hl-node.k-cloud rect.box{fill:rgba(174,129,255,.06);stroke:rgba(174,129,255,.5)}
.hl-node.k-vpn.down rect.box{stroke:var(--hl-pink)}
.hl-node.k-screen rect.box{fill:rgba(249,38,114,.05);stroke:rgba(249,38,114,.55)}
.hl-node.k-pi:hover>rect.box{stroke:var(--hl-line)}
.hl .dot-status{transition:fill .25s}
.hl .bar-bg{fill:var(--hl-line)}
.hl .bar{fill:var(--hl-green);transition:width .15s}
.hl .bar.hot{fill:var(--hl-orange)} .hl .bar.vhot{fill:var(--hl-pink)}
.hl .pkt{pointer-events:none}
.hl .flash{animation:hl-flash .6s ease-out}
@keyframes hl-flash{0%{fill:rgba(230,219,116,.35)}100%{fill:var(--hl-bg2)}}
.hl-ctrl{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0}
.hl-btn{font:500 14px/1 var(--hl-sans);color:var(--hl-ink);background:var(--hl-bg2);border:1.5px solid var(--hl-line);
border-radius:999px;padding:10px 14px;min-height:42px;cursor:pointer;transition:border-color .2s,background .2s,opacity .2s}
.hl-btn:hover:not(:disabled){border-color:var(--hl-yellow)}
.hl-btn:focus-visible{outline:2px solid var(--hl-yellow);outline-offset:2px}
.hl-btn:disabled{opacity:.38;cursor:not-allowed}
.hl-btn.p{border-color:var(--hl-pink)} .hl-btn.g{border-color:rgba(166,226,46,.6)} .hl-btn.o{border-color:rgba(253,151,31,.6)}
.hl-btn.danger{color:var(--hl-pink)}
.hl-chips{display:flex;flex-wrap:wrap;gap:6px;width:100%}
.hl-chips[hidden]{display:none}
.hl-chip{font:13px/1 var(--hl-mono);color:var(--hl-ink);background:transparent;border:1.5px dashed var(--hl-pink);border-radius:6px;padding:10px 12px;min-height:40px;cursor:pointer}
.hl-chip:disabled{opacity:.35;cursor:default;text-decoration:line-through}
.hl-low{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:14px}
.hl.is-tall .hl-low{grid-template-columns:1fr}
.hl-panel{background:var(--hl-bg2);border:1.5px solid var(--hl-line);border-radius:8px;padding:10px 12px;min-width:0}
.hl-panel h4{margin:0 0 6px;font:600 12px/1.2 var(--hl-mono);color:var(--hl-yellow);text-transform:lowercase;letter-spacing:.02em}
.hl-log{list-style:none;margin:0;padding:0;font:12.5px/1.5 var(--hl-mono);color:var(--hl-dim);min-height:9em}
.hl-log li{white-space:normal;overflow-wrap:anywhere}
.hl-log li:last-child{color:var(--hl-ink)}
.hl-log .who{color:var(--hl-cyan)} .hl-log .who.w-warn{color:var(--hl-orange)} .hl-log .who.w-bad{color:var(--hl-pink)} .hl-log .who.w-ok{color:var(--hl-green)}
.hl-dash{width:100%;border-collapse:collapse;font:12.5px/1.4 var(--hl-mono)}
.hl-dash th{text-align:left;color:var(--hl-dim);font-weight:400;padding:2px 4px;border-bottom:1px solid var(--hl-line)}
.hl-dash td{padding:4px;border-bottom:1px solid rgba(62,61,50,.5);white-space:nowrap}
.hl-dash td.n{text-align:right}
.hl-dash tr{cursor:pointer}
.hl-dash tr:hover td{background:rgba(255,255,255,.03)}
.hl-dash .s-up{color:var(--hl-green)} .hl-dash .s-busy{color:var(--hl-cyan)} .hl-dash .s-restarting,.hl-dash .s-starting,.hl-dash .s-nonet{color:var(--hl-orange)} .hl-dash .s-off{color:var(--hl-dim)}
.hl-dash.stale{opacity:.35}
.hl-dash-note{font:12px var(--hl-mono);color:var(--hl-orange);margin:4px 0 0;min-height:1em}
.hl-card{position:absolute;left:8px;bottom:8px;width:min(340px,calc(100% - 16px));background:var(--hl-bg2);
border:1.5px solid var(--hl-yellow);border-radius:10px;padding:12px 14px 14px;box-shadow:0 10px 30px rgba(0,0,0,.45);z-index:2}
.hl-card[hidden]{display:none}
.hl-card h3{margin:0;font:600 19px/1.2 var(--hl-display);color:var(--hl-ink)}
.hl-card .k{font:12px var(--hl-mono);color:var(--hl-yellow);margin:2px 0 8px}
.hl-card p{margin:0 0 10px;font-size:14.5px;line-height:1.5;color:var(--hl-ink)}
.hl-card .st{font:12.5px var(--hl-mono);color:var(--hl-dim);margin:-4px 0 10px}
.hl-card .acts{display:flex;flex-wrap:wrap;gap:6px}
.hl-card .x{position:absolute;top:6px;right:6px;width:36px;height:36px;border:0;background:transparent;color:var(--hl-dim);font-size:22px;cursor:pointer;border-radius:6px}
.hl-card .x:hover{color:var(--hl-ink)}
.hl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

let cssInjected = false;
function injectCSS() {
  if (cssInjected || document.getElementById('hl-style')) { cssInjected = true; return; }
  const s = document.createElement('style'); s.id = 'hl-style'; s.textContent = CSS;
  document.head.appendChild(s); cssInjected = true;
}

function svg(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else if (k === 'text') e.textContent = attrs[k];
    else e.setAttribute(k, attrs[k]);
  }
  for (const c of kids) if (c != null) e.append(c);
  return e;
}
function polyLen(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}
function pointAt(pts, cum, d) {
  if (d <= 0) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (d <= cum[i]) {
      const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    }
  }
  return pts[pts.length - 1];
}
const fmtUp = (s) => s < 60 ? `${Math.floor(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;

// ================================================================ mount
export function mountHomelab(el, opts = {}) {
  injectCSS();
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = opts.reducedMotion ?? (mq ? mq.matches : false);
  const onMQ = (e) => { if (opts.reducedMotion == null) reduced = e.matches; };
  mq && mq.addEventListener && mq.addEventListener('change', onMQ);

  // ------------------------------------------------------------ state
  let S;
  function freshState() {
    const c = {};
    for (const n of CONTAINERS) c[n] = { st: 'up', since: -Math.random() * 3600 * 24 * 9 - 3600 * 24 * 3, busy: 0, until: 0 };
    return {
      t: 0, power: true, booting: 0, vpn: true, c,
      jobs: [], // {id,title,kind,progress,phase}
      films: [], shows: [], books: [BOOK],
      streams: [], // {id, title, kind:'tv'|'phone'|'book', app}
      temp: 46, throttled: false,
      filmIdx: 0, epIdx: 0, seq: 1,
      logs: [],
      pendingImports: [], // waiting for an *arr to come back
      warnedVpn: false, warnedHot: false,
    };
  }
  S = freshState();
  let timers = []; // {at, fn}
  const after = (sec, fn) => timers.push({ at: S.t + sec, fn });

  // ------------------------------------------------------------ DOM
  el.textContent = '';
  const root = h('div', { class: 'hl' });
  const hint = h('p', { class: 'hl-hint' });
  hint.innerHTML = 'Tap any box to poke it. Or <b>request a film</b> and follow it in.';
  const stage = h('div', { class: 'hl-stage' });
  const card = h('div', { class: 'hl-card', hidden: '', role: 'dialog', 'aria-live': 'polite' });
  const ctrl = h('div', { class: 'hl-ctrl' });
  const chips = h('div', { class: 'hl-chips', hidden: '' });
  const logEl = h('ol', { class: 'hl-log', role: 'log', 'aria-label': 'Server log' });
  const dash = h('table', { class: 'hl-dash' });
  const dashNote = h('p', { class: 'hl-dash-note' });
  const low = h('div', { class: 'hl-low' },
    h('div', { class: 'hl-panel' }, h('h4', { text: 'docker logs -f' }), logEl),
    h('div', { class: 'hl-panel' }, h('h4', { text: 'portainer · containers' }), dash, dashNote));
  root.append(hint, stage, ctrl, chips, low);
  el.appendChild(root);

  // controls
  const B = {};
  const mkBtn = (key, label, cls, fn) => (B[key] = h('button', { class: 'hl-btn ' + cls, type: 'button', text: label, onclick: fn }));
  ctrl.append(
    mkBtn('film', 'Request a film', 'p', () => { chips.hidden = !chips.hidden; renderChips(); }),
    mkBtn('ep', 'New episode airs', 'p', () => newEpisode()),
    mkBtn('tv', 'Watch on TV', 'g', () => watch('tv')),
    mkBtn('phone', 'Watch on a phone', 'o', () => watch('phone')),
    mkBtn('book', 'Listen to a book', 'g', () => watch('book')),
    mkBtn('plug', 'Pull the plug', 'danger', () => togglePower()),
  );
  function renderChips() {
    chips.textContent = '';
    for (const f of FILMS) {
      const label = `${f.t} (${f.y})`;
      const taken = S.films.includes(label) || S.jobs.some((j) => j.title === label);
      chips.append(h('button', { class: 'hl-chip', type: 'button', text: label, disabled: taken ? '' : null, onclick: () => { chips.hidden = true; requestFilm(label); } }));
      if (!taken) chips.lastChild.removeAttribute('disabled');
    }
    chips.append(h('span', { class: 'hl-hint', style: 'margin:6px 0 0;width:100%', text: '// open movies and public-domain films only' }));
  }

  // dashboard rows
  const dashRows = {};
  dash.append(h('thead', {}, h('tr', {}, h('th', { text: 'container' }), h('th', { text: 'state' }), h('th', { text: 'cpu/400%', class: 'n' }), h('th', { text: 'up' }))));
  const tb = h('tbody'); dash.append(tb);
  for (const n of CONTAINERS) {
    const r = h('tr', { onclick: () => openCard(n) },
      h('td', { text: n }), h('td'), h('td', { class: 'n' }), h('td'));
    dashRows[n] = r; tb.append(r);
  }

  // ------------------------------------------------------------ SVG build
  let L, svgEl, nodeEls = {}, edgeEls = {}, pktLayer, paths = {}, layoutName = '';
  function build(name) {
    layoutName = name; L = LAYOUTS[name];
    root.classList.toggle('is-tall', name === 'tall');
    stage.textContent = '';
    svgEl = svg('svg', { viewBox: `0 0 ${L.w} ${L.h}`, role: 'group', 'aria-label': 'Diagram of my home server. Each box is a button.' });
    stage.append(svgEl, card);
    nodeEls = {}; edgeEls = {}; paths = {};
    const N = L.nodes;
    const eLayer = svg('g', {}, svgEl);
    const nLayer = svg('g');
    // nodes: containers first painted in order so pi < ssd < folders etc.
    const order = ['pi', 'internet', 'vpn', 'gluetun', 'qbittorrent', 'radarr', 'sonarr', 'jellyfin', 'audiobookshelf', 'portainer', 'ssd', 'downloads', 'films', 'shows', 'books', 'temp', 'screen'];
    for (const id of order) nodeEls[id] = makeNode(id, N[id], nLayer);
    // edges
    for (const [id, def] of Object.entries(L.edges)) {
      const pts = Array.isArray(def) ? def : def.pts;
      const cum = polyLen(pts);
      paths[id] = { pts, cum, len: cum[cum.length - 1], wall: def.wall != null ? cum[def.wall] : null };
      edgeEls[id] = svg('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: 'hl-edge' + (id === 'tunnel' || id === 'vpnNet' ? ' tunnel' : '') }, eLayer);
    }
    pktLayer = svg('g', {}, svgEl);
    svgEl.appendChild(nLayer);
    // packets sit above edges but under the boxes, except we want them visible
    // crossing boxes' borders: keep a second layer on top for "landing" flashes.
    svgEl.appendChild(pktLayer); // on top: dots are small, they read as travelling over the board
    for (const p of packets) p.el = null;
    lastText = {};
    render(true);
  }

  function makeNode(id, r, parent) {
    const [x, y, w, hh] = r;
    const kind = CONTAINERS.includes(id) ? (id === 'gluetun' ? 'k-container k-group' : 'k-container')
      : id === 'pi' ? 'k-pi' : id === 'ssd' ? 'k-ssd' : ['downloads', 'films', 'shows', 'books'].includes(id) ? 'k-folder'
      : id === 'internet' ? 'k-cloud' : id === 'vpn' ? 'k-cloud k-vpn' : id === 'screen' ? 'k-screen' : 'k-temp';
    const g = svg('g', { class: 'hl-node ' + kind, tabindex: id === 'pi' ? '-1' : '0', role: 'button', 'data-id': id }, parent);
    const box = svg('rect', { class: 'box', x, y, width: w, height: hh, rx: id === 'pi' ? 14 : 7 }, g);
    const o = { g, box, r };
    const pad = 12;
    if (id === 'pi') {
      const [lx, ly, anchor] = L.piLabel;
      o.name = svg('text', { x: lx, y: ly, 'text-anchor': anchor, class: 't-pi' }, g);
      o.name.textContent = 'raspberry pi 5 · printed case';
      // the pi box is big: only its label is a target, not the whole area
      box.style.pointerEvents = 'none';
      const hit = svg('rect', { x: lx - (anchor === 'end' ? 236 : 0), y: ly - 16, width: 236, height: 24, fill: 'transparent' }, g);
      hit.style.cursor = 'pointer';
      g.setAttribute('tabindex', '0');
      return o;
    }
    if (id === 'gluetun') {
      o.name = svg('text', { x: x + pad, y: y + 24, class: 't-name' }, g); o.name.textContent = 'gluetun';
      o.sub = layoutName === 'wide'
        ? svg('text', { x: x + pad, y: y + hh - 18, class: 't-sub' }, g)
        : svg('text', { x: x + w - pad, y: y + 24, class: 't-sub', 'text-anchor': 'end' }, g);
      if (layoutName === 'wide') { const v = svg('text', { x: x + pad, y: y + hh - 36, class: 't-sub' }, g); v.textContent = 'vpn tunnel'; v.style.opacity = '.6'; }
      return o;
    }
    if (id === 'ssd') {
      o.name = svg('text', { x: x + pad, y: y + 24, class: 't-name' }, g); o.name.textContent = '1 TB SSD';
      o.sub = svg('text', { x: x + w - pad, y: y + 24, class: 't-sub', 'text-anchor': 'end' }, g);
      return o;
    }
    if (id === 'temp') {
      o.name = svg('text', { x: x + pad, y: y + hh / 2 + 5, class: 't-sub' }, g);
      const bx = x + 150, bw = w - 150 - 110;
      svg('rect', { class: 'bar-bg', x: bx, y: y + hh / 2 - 4, width: bw, height: 8, rx: 4 }, g);
      o.bar = svg('rect', { class: 'bar', x: bx, y: y + hh / 2 - 4, width: 0, height: 8, rx: 4 }, g);
      o.barW = bw;
      // 80 °C mark
      const mx = bx + bw * ((80 - 25) / (95 - 25));
      svg('line', { x1: mx, x2: mx, y1: y + hh / 2 - 9, y2: y + hh / 2 + 9, stroke: 'var(--hl-pink)', 'stroke-width': 2 }, g);
      o.sub = svg('text', { x: x + w - pad, y: y + hh / 2 + 5, class: 't-sub', 'text-anchor': 'end' }, g);
      return o;
    }
    const big = !['downloads', 'films', 'shows', 'books'].includes(id);
    o.name = svg('text', { x: x + pad, y: y + (big ? 26 : 24), class: big ? 't-name' : 't-sub' }, g);
    o.name.textContent = id === 'screen' ? 'your screens' : id === 'internet' ? 'internet' : id === 'vpn' ? 'vpn server'
      : ['downloads', 'films', 'shows', 'books'].includes(id) ? id + '/' : id === 'audiobookshelf' ? (layoutName === 'wide' ? 'audiobook-' : 'audiobookshelf') : id;
    if (id === 'audiobookshelf' && layoutName === 'wide') {
      const n2 = svg('text', { x: x + pad, y: y + 45, class: 't-name' }, g); n2.textContent = 'shelf';
      o.sub = svg('text', { x: x + pad, y: y + 64, class: 't-sub' }, g);
    } else if (id === 'screen') {
      o.lines = [];
      const wide = layoutName === 'wide';
      for (let i = 0; i < (wide ? 8 : 4); i++) o.lines.push(svg('text', { x: x + pad, y: y + (wide ? 50 + i * 20 : 46 + i * 17), class: 't-sub' }, g));
    } else {
      o.sub = svg('text', { x: x + pad, y: y + (big ? 50 : 46), class: 't-sub' }, g);
    }
    if (id === 'portainer') { o.name.setAttribute('y', y + 27); o.sub.setAttribute('x', x + w - pad); o.sub.setAttribute('y', y + 27); o.sub.setAttribute('text-anchor', 'end'); }
    if (id === 'qbittorrent') {
      o.name.setAttribute('y', y + 24); o.sub.setAttribute('y', y + 44);
      svg('rect', { class: 'bar-bg', x: x + pad, y: y + hh - 16, width: w - pad * 2, height: 6, rx: 3 }, g);
      o.bar = svg('rect', { class: 'bar', x: x + pad, y: y + hh - 16, width: 0, height: 6, rx: 3 }, g);
      o.barW = w - pad * 2;
    }
    return o;
  }

  // node interaction (event delegation)
  function onNodeActivate(e) {
    const g = e.target.closest && e.target.closest('.hl-node');
    if (!g) return;
    const id = g.getAttribute('data-id');
    // pi: only via its label hit area
    if (id === 'pi' && e.type === 'click' && e.target.tagName === 'rect' && e.target.classList.contains('box')) return;
    openCard(id);
  }
  stage.addEventListener('click', (e) => { if (e.target.closest('.hl-card')) return; onNodeActivate(e); });
  stage.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.hl-node')) { e.preventDefault(); onNodeActivate(e); }
    if (e.key === 'Escape') closeCard();
  });

  // ------------------------------------------------------------ card
  let cardId = null;
  function openCard(id) {
    if (INFO[id] && INFO[id].alias) id = INFO[id].alias;
    cardId = id; card.hidden = false;
    for (const k in nodeEls) nodeEls[k].g.classList.toggle('sel', k === id);
    renderCard(true);
  }
  function closeCard() {
    cardId = null; card.hidden = true;
    for (const k in nodeEls) nodeEls[k].g.classList.remove('sel');
  }
  let cardKey = '';
  function renderCard(force) {
    if (!cardId) return;
    const id = cardId, I = INFO[id];
    const acts = [];
    const act = (label, fn, cls = '', dis = false) => acts.push({ label, fn, cls, dis });
    let st = '';
    if (CONTAINERS.includes(id)) {
      const c = S.c[id];
      st = `state: ${stLabel(id)}${c.st === 'up' || c.st === 'busy' || c.st === 'nonet' ? ' · up ' + fmtUp(S.t - c.since) : ''}`;
      if (id === 'gluetun') act(S.vpn ? 'Cut the VPN' : 'Reconnect VPN', () => toggleVpn(), 'p', !S.power);
      if (id === 'radarr') act('Request a film', () => { chips.hidden = false; renderChips(); chips.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }); }, 'p', !S.power);
      if (id === 'sonarr') act('New episode airs', () => newEpisode(), 'p', !canEp());
      if (id === 'jellyfin') { act('Watch on TV', () => watch('tv'), 'g', !canWatch('tv')); act('Watch on a phone', () => watch('phone'), 'o', !canWatch('phone')); }
      if (id === 'audiobookshelf') act('Listen to a book', () => watch('book'), 'g', !canWatch('book'));
      act(id === 'qbittorrent' && c.st === 'nonet' ? 'Restart it (fixes the network)' : 'Restart', () => restart(id), '', !S.power || c.st === 'restarting' || c.st === 'starting' || c.st === 'off');
    } else if (id === 'vpn') {
      st = `tunnel: ${S.power && S.vpn && S.c.gluetun.st === 'up' ? 'up' : 'down'}${S.c.qbittorrent.st === 'nonet' ? ' · but qBittorrent lost its way in' : ''}`;
      act(S.vpn ? 'Cut the VPN' : 'Reconnect VPN', () => toggleVpn(), 'p', !S.power);
    } else if (id === 'pi') {
      st = S.power ? (S.booting ? 'booting…' : `on · ${Math.round(S.temp)} °C`) : 'off';
      act(S.power ? 'Pull the plug' : 'Plug it back in', () => togglePower(), 'danger');
    } else if (id === 'screen') {
      st = S.streams.length ? `${S.streams.length} playing` : 'nothing playing';
      act('Watch on TV', () => watch('tv'), 'g', !canWatch('tv'));
      act('Watch on a phone', () => watch('phone'), 'o', !canWatch('phone'));
      act('Stop everything', () => stopAll(), '', !S.streams.length);
    } else if (id === 'temp') {
      st = `${Math.round(S.temp)} °C · ${S.streams.filter((s) => s.kind === 'phone').length} transcoding`;
      act('Add a phone', () => watch('phone'), 'o', !canWatch('phone'));
      act('Stop everything', () => stopAll(), '', !S.streams.length);
    } else if (id === 'ssd') {
      st = `films ${S.films.length} · shows ${S.shows.length} · books ${S.books.length}`;
    } else if (id === 'internet') {
      st = S.jobs.length ? `${S.jobs.length} download${S.jobs.length > 1 ? 's' : ''} in flight` : 'quiet';
    }
    const key = id + '|' + st + '|' + acts.map((a) => a.label + a.dis).join();
    if (!force && key === cardKey) return;
    cardKey = key;
    card.textContent = '';
    card.append(
      h('button', { class: 'x', type: 'button', 'aria-label': 'Close', text: '×', onclick: closeCard }),
      h('h3', { text: I.title }), h('div', { class: 'k', text: I.kind }),
      h('p', { text: I.body }),
      st ? h('div', { class: 'st', text: st }) : null,
    );
    const a = h('div', { class: 'acts' });
    for (const x of acts) {
      const b = h('button', { class: 'hl-btn ' + x.cls, type: 'button', text: x.label, onclick: () => { x.fn(); renderCard(true); } });
      if (x.dis) b.disabled = true;
      a.append(b);
    }
    card.append(a);
  }

  // ------------------------------------------------------------ log
  function log(who, msg, tone = '') {
    S.logs.push({ who, msg, tone });
    if (S.logs.length > 8) S.logs.shift();
    logEl.textContent = '';
    for (const l of S.logs) {
      const li = h('li');
      li.append(h('span', { class: 'who' + (l.tone ? ' w-' + l.tone : ''), text: `[${l.who}] ` }), l.msg);
      logEl.append(li);
    }
  }

  // ------------------------------------------------------------ packets
  // route = [[edgeId, reversed?], ...]
  let packets = [];
  function routePts(route) {
    let pts = [], wallD = null, acc = 0, edges = [];
    for (const [id, rev] of route) {
      const p = paths[id]; if (!p) continue;
      edges.push(id);
      let seg = p.pts.slice(); if (rev) seg.reverse();
      if (p.wall != null) wallD = acc + (rev ? p.len - p.wall : p.wall);
      if (pts.length) seg = seg.slice(1);
      pts = pts.concat(seg);
      acc += p.len;
    }
    return { pts, cum: polyLen(pts), wallD, edges };
  }
  function send(route, { color = 'var(--hl-cyan)', r = 5, speed = 360, onDone, tunnel = false, kind = 'msg' } = {}) {
    const R = routePts(route);
    const len = R.cum[R.cum.length - 1];
    const pk = { R, len, d: 0, color, r, speed, onDone, tunnel, kind, el: null, dead: false, pop: 0,
      dur: reduced ? Math.min(0.5, len / speed) : len / speed, age: 0 };
    packets.push(pk);
    return pk;
  }
  function tunnelOpen() { return S.power && S.vpn && S.c.gluetun.st === 'up' && S.c.qbittorrent.st !== 'nonet'; }

  // ------------------------------------------------------------ actions
  const live = (n) => S.power && !S.booting && (S.c[n].st === 'up' || S.c[n].st === 'busy');
  function stLabel(n) {
    if (!S.power) return 'off';
    const s = S.c[n].st;
    return s === 'nonet' ? 'up · no network' : s === 'busy' ? 'working' : s;
  }

  function requestFilm(title) {
    if (!S.power) return log('you', 'nothing answers. the Pi is unplugged.', 'bad');
    if (!live('radarr')) return log('radarr', 'not up right now. give it a second.', 'warn');
    S.jobs.push({ id: S.seq++, title, kind: 'film', progress: 0, phase: 'asking' });
    log('you', `asked for "${title}"`);
    renderChips();
    send([['request', 0]], { color: 'var(--hl-pink)', r: 7, speed: 300, onDone: () => searchPhase('radarr', title) });
  }
  function canEp() { return S.power && !S.booting && S.epIdx < EPISODES.length && !S.jobs.some((j) => j.kind === 'show'); }
  function newEpisode() {
    if (!S.power) return log('sonarr', 'off. episodes will wait.', 'warn');
    if (S.epIdx >= EPISODES.length) return log('sonarr', 'that\'s every Caminandes episode. the llama rests.');
    if (S.jobs.some((j) => j.kind === 'show')) return log('sonarr', 'one episode at a time.', 'warn');
    if (!live('sonarr')) return log('sonarr', 'not up right now.', 'warn');
    const title = EPISODES[S.epIdx++];
    S.jobs.push({ id: S.seq++, title, kind: 'show', progress: 0, phase: 'search' });
    log('sonarr', `new episode out: ${title}. nobody asked, grabbing it anyway`);
    searchPhase('sonarr', title);
  }
  function jobOf(title) { return S.jobs.find((j) => j.title === title); }
  function searchPhase(app, title) {
    const j = jobOf(title); if (!j) return;
    if (!live(app)) { j.phase = 'lost'; dropJob(j); return log(app, `went down before it could search for "${title}"`, 'warn'); }
    j.phase = 'search'; S.c[app].busy++;
    log(app, `searching indexers for "${title}"…`);
    const out = app === 'radarr' ? 'radarrSearch' : 'sonarrSearch';
    send([[out, 0]], { speed: 420, onDone: () => send([[out, 1]], { speed: 420, onDone: () => {
      S.c[app].busy = Math.max(0, S.c[app].busy - 1);
      if (!live(app)) { dropJob(j); return log(app, 'lost the search result while restarting', 'warn'); }
      log(app, 'found a release. handing it to qbittorrent');
      const grab = app === 'radarr' ? 'radarrGrab' : 'sonarrGrab';
      send([[grab, 0]], { speed: 300, onDone: () => { j.phase = 'download'; log('qbittorrent', `added "${title}". downloading through the tunnel`); } });
    } }) });
  }
  function dropJob(j) { S.jobs = S.jobs.filter((x) => x !== j); renderChips(); }

  function finishDownload(j) {
    j.phase = 'moving';
    log('qbittorrent', `"${j.title}" done → downloads/`, 'ok');
    send([['toDownloads', 0]], { color: 'var(--hl-orange)', r: 7, speed: 260, onDone: () => importPhase(j) });
  }
  function importPhase(j) {
    const app = j.kind === 'film' ? 'radarr' : 'sonarr';
    if (!live(app)) { j.phase = 'waitimport'; return log(app, `is down. "${j.title}" waits in downloads/`, 'warn'); }
    j.phase = 'import';
    const dir = j.kind === 'film' ? 'films' : 'shows';
    log(app, `filing it into ${dir}/ (symlinked, tidy names)`);
    send([[j.kind === 'film' ? 'toFilms' : 'toShows', 0]], { color: 'var(--hl-orange)', r: 7, speed: 200, onDone: () => {
      (j.kind === 'film' ? S.films : S.shows).push(j.title);
      flash(dir);
      send([[j.kind === 'film' ? 'filmsToJelly' : 'showsToJelly', 0]], { color: 'var(--hl-orange)', r: 5, speed: 380, onDone: () => {
        dropJob(j);
        log('jellyfin', `new in the library: "${j.title}". press watch`, 'ok');
        flash('jellyfin');
      } });
    } });
  }

  function canWatch(kind) {
    if (!S.power || S.booting || S.streams.length >= MAX_STREAMS) return false;
    if (kind === 'book') return live('audiobookshelf');
    return live('jellyfin') && (S.films.length + S.shows.length) > 0;
  }
  function watch(kind) {
    if (!S.power) return log('you', 'black screen. the Pi is unplugged.', 'bad');
    if (S.streams.length >= MAX_STREAMS) return log('you', `${MAX_STREAMS} screens is plenty. stop one first.`, 'warn');
    if (kind === 'book') {
      if (!live('audiobookshelf')) return log('audiobookshelf', 'not up right now.', 'warn');
      const at = ['2h 14m', '0h 41m', '3h 02m'][S.streams.filter((s) => s.kind === 'book').length % 3];
      S.streams.push({ id: S.seq++, title: BOOK, kind: 'book', app: 'audiobookshelf', next: 0 });
      return log('audiobookshelf', `resuming "${BOOK}" at ${at}`, 'ok');
    }
    if (!live('jellyfin')) return log('jellyfin', 'not up right now.', 'warn');
    const lib = [...S.films, ...S.shows];
    if (!lib.length) return log('jellyfin', 'library is empty. request a film first.', 'warn');
    const title = lib[S.streams.filter((s) => s.app === 'jellyfin').length % lib.length];
    S.streams.push({ id: S.seq++, title, kind, app: 'jellyfin', next: 0 });
    log('jellyfin', kind === 'tv' ? `direct play "${title}" on the TV. barely any CPU`
      : S.streams.filter((s) => s.kind === 'phone').length > 1 ? `another phone, another transcode. the CPU is sweating`
      : `transcoding "${title}" for a phone. no hardware encoder, so the CPU does it all`, kind === 'tv' ? 'ok' : 'warn');
  }
  function stopAll() {
    if (S.streams.length) log('you', 'stopped everything');
    S.streams = [];
  }
  function dropStreams(app, why) {
    const n = S.streams.filter((s) => s.app === app).length;
    if (!n) return;
    S.streams = S.streams.filter((s) => s.app !== app);
    log(app, `${n} stream${n > 1 ? 's' : ''} cut off (${why})`, 'bad');
  }

  function restart(n) {
    if (!S.power) return;
    const c = S.c[n];
    if (c.st === 'restarting' || c.st === 'starting') return;
    log('docker', `restart ${n}`);
    c.st = 'restarting'; c.busy = 0;
    if (n === 'jellyfin' || n === 'audiobookshelf') dropStreams(n, 'restarting');
    if (n === 'gluetun') log('gluetun', 'tunnel closing. firewall stays shut', 'warn');
    const dur = n === 'gluetun' ? 3.2 : n === 'jellyfin' ? 3 : 2.2;
    after(dur, () => {
      if (!S.power) return;
      c.st = 'up'; c.since = S.t;
      log(n, n === 'gluetun' ? 'tunnel up again' : 'started', 'ok');
      if (n === 'gluetun' && S.c.qbittorrent.st !== 'off') {
        S.c.qbittorrent.st = 'nonet';
        after(0.4, () => log('qbittorrent', 'lost the network it borrowed from gluetun. restart me too', 'bad'));
      }
      if (n === 'qbittorrent' && S.c.gluetun.st === 'up') log('qbittorrent', 'back on gluetun\'s network. resuming');
      if (n === 'radarr' || n === 'sonarr') resumeImports(n);
    });
  }
  function resumeImports(app) {
    for (const j of S.jobs) if (j.phase === 'waitimport' && (j.kind === 'film' ? 'radarr' : 'sonarr') === app) importPhase(j);
  }
  function toggleVpn() {
    if (!S.power) return;
    S.vpn = !S.vpn;
    if (!S.vpn) { log('vpn', 'tunnel cut', 'bad'); log('gluetun', 'tunnel down → firewall blocks qbittorrent. nothing leaks', 'warn'); }
    else log('gluetun', 'tunnel reconnected. traffic flows again', 'ok');
  }
  function togglePower() {
    if (S.power) {
      S.power = false; S.booting = 0;
      for (const n of CONTAINERS) { S.c[n].st = 'off'; S.c[n].busy = 0; }
      S.streams = []; packets = []; pktLayer && (pktLayer.textContent = '');
      timers = [];
      for (const j of S.jobs) if (j.phase !== 'download') j.phase = j.phase === 'moving' || j.phase === 'import' ? 'waitimport' : 'download';
      log('pi', 'power cut. everything stops mid-sentence.', 'bad');
      B.plug.textContent = 'Plug it back in';
    } else {
      S.power = true; S.booting = 1;
      B.plug.textContent = 'Pull the plug';
      log('pi', 'booting…');
      after(2.6, () => {
        S.booting = 0;
        log('docker', 'restart: unless-stopped → bringing everyone back');
        const order = ['gluetun', 'portainer', 'radarr', 'sonarr', 'jellyfin', 'audiobookshelf'];
        order.forEach((n, i) => { S.c[n].st = 'starting'; after(0.5 + i * 0.45, () => { if (!S.power) return; S.c[n].st = 'up'; S.c[n].since = S.t; }); });
        S.c.qbittorrent.st = 'starting';
        after(0.6, () => log('qbittorrent', 'waiting for gluetun to be healthy'));
        after(3.4, () => {
          if (!S.power) return;
          S.c.qbittorrent.st = 'up'; S.c.qbittorrent.since = S.t;
          log('qbittorrent', S.jobs.some((j) => j.phase === 'download') ? 'up. resuming where it left off' : 'up', 'ok');
          resumeImports('radarr'); resumeImports('sonarr');
        });
      });
    }
  }

  function flash(id) {
    const n = nodeEls[id]; if (!n || reduced) return;
    n.box.classList.remove('flash'); void n.box.getBBox(); n.box.classList.add('flash');
  }

  // ------------------------------------------------------------ tick
  let spawnAcc = 0;
  function tick(dt) {
    S.t += dt;
    // timers
    const due = timers.filter((x) => x.at <= S.t);
    timers = timers.filter((x) => x.at > S.t);
    for (const x of due) x.fn();

    // job progress
    const dl = S.jobs.filter((j) => j.phase === 'download');
    const qbOK = S.power && S.c.qbittorrent.st === 'up';
    if (dl.length && qbOK && tunnelOpen()) {
      const rate = (S.throttled ? 0.07 : 0.13) / dl.length;
      for (const j of dl) { j.progress = Math.min(1, j.progress + rate * dt); if (j.progress >= 1) finishDownload(j); }
    }
    if (dl.length && qbOK && !tunnelOpen() && !S.warnedVpn) { S.warnedVpn = true; }
    if (tunnelOpen()) S.warnedVpn = false;

    // continuous packets
    spawnAcc += dt;
    if (S.power && spawnAcc > (reduced ? 0.9 : 0.16)) {
      spawnAcc = 0;
      if (dl.length && qbOK) {
        if (tunnelOpen()) {
          if (Math.random() < 0.85) send([['vpnNet', 1], ['tunnel', 1]], { color: 'var(--hl-green)', r: 4, speed: 300, tunnel: true });
          if (Math.random() < 0.15) send([['tunnel', 0], ['vpnNet', 0]], { color: 'var(--hl-cyan)', r: 3, speed: 300, tunnel: true });
        } else if (S.c.qbittorrent.st === 'up' && Math.random() < 0.5) {
          send([['tunnel', 0], ['vpnNet', 0]], { color: 'var(--hl-cyan)', r: 4, speed: 200, tunnel: true }); // will bounce
        }
      }
      for (const s of S.streams) {
        if (!live(s.app)) continue;
        const stutter = s.kind === 'phone' && S.throttled && Math.random() < 0.6;
        if (stutter) continue;
        if (Math.random() < (s.kind === 'book' ? 0.35 : 0.7)) send([[s.app === 'jellyfin' ? 'jellyStream' : 'absStream', 0]], {
          color: s.kind === 'phone' ? 'var(--hl-orange)' : 'var(--hl-green)', r: s.kind === 'book' ? 3 : 4, speed: 260 });
      }
    }

    // move packets
    for (const p of packets) {
      p.age += dt;
      if (p.pop) { p.pop += dt; if (p.pop > 0.45) p.dead = true; continue; }
      if (reduced) {
        if (p.tunnel && !tunnelOpen() && p.R.wallD != null) { p.d = p.R.wallD; p.pop = 0.0001; continue; }
        if (p.age >= p.dur) { p.d = p.len; p.dead = true; p.onDone && p.onDone(); }
        continue;
      }
      const nd = p.d + p.speed * dt;
      if (p.tunnel && p.R.wallD != null && !tunnelOpen()) {
        // stop at gluetun's wall from either side
        if ((p.d <= p.R.wallD && nd >= p.R.wallD) || (Math.abs(p.d - p.R.wallD) < 0.5)) { p.d = p.R.wallD; p.pop = 0.0001; continue; }
      }
      p.d = nd;
      if (p.d >= p.len) { p.d = p.len; p.dead = true; p.onDone && p.onDone(); }
    }
    for (const p of packets) if (p.dead && p.el) { p.el.remove(); p.el = null; }
    packets = packets.filter((p) => !p.dead);
    if (packets.length > 160) { for (const p of packets.slice(0, packets.length - 160)) if (p.el) p.el.remove(); packets = packets.slice(-160); }

    // load + temperature (illustrative numbers)
    const trans = S.streams.filter((s) => s.kind === 'phone' && live('jellyfin')).length;
    const direct = S.streams.filter((s) => s.kind !== 'phone').length;
    const target = !S.power ? 24 : S.booting ? 40 : 45 + trans * 12 + direct * 1.5 + (dl.length && tunnelOpen() ? 3 : 0);
    S.temp += (target - S.temp) * Math.min(1, dt * (target > S.temp ? 0.35 : 0.25));
    if (!S.throttled && S.temp >= 80) { S.throttled = true; log('kernel', `${Math.round(S.temp)} °C. throttling the CPU. phones start buffering`, 'bad'); }
    if (S.throttled && S.temp < 77) { S.throttled = false; log('kernel', 'cooled down. full speed again', 'ok'); }

    // container cpu
    const cpu = {
      gluetun: 0.4 + (dl.length && tunnelOpen() ? 6 : 0),
      qbittorrent: 0.6 + (dl.length && tunnelOpen() && S.c.qbittorrent.st === 'up' ? 18 * dl.length : 0),
      radarr: 0.5 + S.c.radarr.busy * 22 + (S.jobs.some((j) => j.kind === 'film' && j.phase === 'import') ? 15 : 0),
      sonarr: 0.5 + S.c.sonarr.busy * 22 + (S.jobs.some((j) => j.kind === 'show' && j.phase === 'import') ? 15 : 0),
      jellyfin: 0.8 + trans * (S.throttled ? 88 : 96) + S.streams.filter((s) => s.kind === 'tv').length * 2,
      audiobookshelf: 0.3 + S.streams.filter((s) => s.kind === 'book').length * 1.2,
      portainer: 0.4,
    };
    S.cpu = cpu;
  }

  // ------------------------------------------------------------ render
  let lastText = {};
  const setText = (k, el, v) => { if (el && lastText[k] !== v) { lastText[k] = v; el.textContent = v; } };
  const setCls = (el, cls, on) => el && el.classList.toggle(cls, !!on);
  let slowAcc = 0;
  function render(force) {
    if (!svgEl) return;
    // packets
    for (const p of packets) {
      if (reduced && !p.pop) continue;
      if (!p.el) { p.el = svg('circle', { class: 'pkt', r: p.r, fill: p.color }, pktLayer); }
      const [x, y] = pointAt(p.R.pts, p.R.cum, p.d);
      p.el.setAttribute('cx', x.toFixed(1)); p.el.setAttribute('cy', y.toFixed(1));
      if (p.pop) {
        const k = p.pop / 0.45;
        p.el.setAttribute('r', (p.r + k * 12).toFixed(1));
        p.el.setAttribute('fill', 'none'); p.el.setAttribute('stroke', 'var(--hl-pink)'); p.el.setAttribute('stroke-width', '2');
        p.el.setAttribute('opacity', (1 - k).toFixed(2));
      }
    }
    // hot edges
    const hot = new Set();
    for (const p of packets) for (const e of p.R.edges) hot.add(e);
    for (const id in edgeEls) setCls(edgeEls[id], 'hot', hot.has(id));
    setCls(edgeEls.tunnel, 'down', S.power && !tunnelOpen());
    setCls(edgeEls.vpnNet, 'down', S.power && !tunnelOpen());

    slowAcc++;
    if (!force && slowAcc % 6) return; // text ~10x a second
    // containers
    for (const n of CONTAINERS) {
      const o = nodeEls[n]; if (!o) continue;
      const c = S.c[n];
      const st = !S.power ? 'off' : S.booting ? 'off' : (c.st === 'up' && c.busy) ? 'busy' : c.st;
      for (const s of ['up', 'busy', 'restarting', 'starting', 'nonet', 'off']) setCls(o.g, 'st-' + s, st === s);
      let sub = !S.power ? 'off' : S.booting ? 'waiting for boot' : c.st === 'restarting' ? 'restarting…' : c.st === 'starting' ? 'starting…' : c.st === 'nonet' ? 'up · no network!' : '';
      if (!sub) {
        if (n === 'gluetun') sub = S.vpn ? 'tunnel up' : 'DOWN · all blocked';
        else if (n === 'qbittorrent') {
          const dl = S.jobs.filter((j) => j.phase === 'download');
          sub = dl.length ? (tunnelOpen() ? `↓ ${dl[0].title.slice(0, 18)}${dl[0].title.length > 18 ? '…' : ''}` : 'stalled · no tunnel') : 'idle';
        } else if (n === 'radarr' || n === 'sonarr') sub = c.busy ? 'searching…' : S.jobs.some((j) => (j.kind === 'film') === (n === 'radarr') && j.phase === 'import') ? 'importing…' : (n === 'radarr' ? `${S.films.length} film${S.films.length === 1 ? '' : 's'}` : `${S.shows.length} episode${S.shows.length === 1 ? '' : 's'}`);
        else if (n === 'jellyfin') {
          const js = S.streams.filter((s) => s.app === 'jellyfin');
          sub = js.length ? (S.throttled && js.some((s) => s.kind === 'phone') ? 'buffering…' : `${js.length} playing`) : `${S.films.length + S.shows.length} in library`;
        } else if (n === 'audiobookshelf') {
          const b = S.streams.filter((s) => s.kind === 'book').length;
          sub = b ? `${b} listening` : `${S.books.length} book`;
        } else if (n === 'portainer') sub = `${CONTAINERS.filter((x) => S.c[x].st === 'up').length}/${CONTAINERS.length} healthy`;
      }
      setText('sub' + n, o.sub, sub);
      if (n === 'gluetun' && o.sub) o.sub.style.fill = S.power && !S.vpn ? 'var(--hl-pink)' : '';
      if (o.bar) {
        const j = S.jobs.find((x) => x.phase === 'download');
        o.bar.setAttribute('width', ((j ? j.progress : 0) * o.barW).toFixed(1));
      }
    }
    // others
    const N = nodeEls;
    const tUp = S.power && S.vpn && S.c.gluetun.st === 'up';
    setCls(N.vpn.g, 'down', S.power && !tUp);
    setText('vpn', N.vpn.sub, !S.power ? '—' : tUp ? 'tunnel up' : 'tunnel down');
    setText('net', N.internet.sub, 'indexers · peers');
    setCls(N.pi.g, 'st-off', !S.power);
    for (const k of ['ssd', 'downloads', 'films', 'shows', 'books', 'temp', 'screen']) setCls(N[k].g, 'st-off', !S.power);
    setText('ssd', N.ssd.sub, 'held by a printed standoff');
    const inDl = S.jobs.filter((j) => ['moving', 'import', 'waitimport'].includes(j.phase)).length;
    setText('dls', N.downloads.sub, inDl ? `${inDl} file${inDl > 1 ? 's' : ''}` : 'empty');
    setText('fil', N.films.sub, `${S.films.length} film${S.films.length === 1 ? '' : 's'}`);
    setText('sho', N.shows.sub, `${S.shows.length} ep${S.shows.length === 1 ? '' : 's'}`);
    setText('boo', N.books.sub, `${S.books.length} book`);
    // temp
    const t = S.temp;
    setText('tmp', N.temp.name, `cpu ${Math.round(t)} °C`);
    N.temp.bar.setAttribute('width', (Math.max(0, Math.min(1, (t - 25) / 70)) * N.temp.barW).toFixed(1));
    setCls(N.temp.bar, 'hot', t >= 65 && t < 80); setCls(N.temp.bar, 'vhot', t >= 80);
    setText('tmps', N.temp.sub, !S.power ? 'off' : S.throttled ? 'throttling!' : t > 68 ? 'toasty' : t > 55 ? 'warm' : 'chill');
    if (N.temp.sub) N.temp.sub.style.fill = S.throttled ? 'var(--hl-pink)' : '';
    // screens
    const lines = N.screen.lines;
    const rows = [];
    if (!S.power) rows.push('no signal');
    else if (!S.streams.length) rows.push('nothing playing');
    else for (const s of S.streams) {
      const short = s.title.length > 13 ? s.title.slice(0, 12) + '…' : s.title;
      const ico = s.kind === 'tv' ? 'tv' : s.kind === 'phone' ? 'phone' : 'book';
      const how = s.kind === 'phone' ? (S.throttled ? 'buffering' : 'transcode') : s.kind === 'tv' ? 'direct' : 'audio';
      if (layoutName === 'wide') { rows.push(`${ico} · ${how}`); rows.push(`▶ ${short}`); }
      else rows.push(`▶ ${ico} · ${s.title.length > 20 ? s.title.slice(0, 19) + '…' : s.title} · ${how}`);
    }
    lines.forEach((ln, i) => setText('scr' + i, ln, rows[i] || ''));

    // dashboard
    const stale = !S.power || S.booting || S.c.portainer.st !== 'up';
    dash.classList.toggle('stale', stale);
    setText('dn', dashNote, !S.power ? 'no connection' : S.booting ? 'booting…' : S.c.portainer.st !== 'up' ? 'portainer is restarting. reconnecting…' : '');
    if (!stale) for (const n of CONTAINERS) {
      const r = dashRows[n], c = S.c[n];
      const st = c.st === 'up' && c.busy ? 'busy' : c.st;
      r.children[1].className = 's-' + st;
      setText('d1' + n, r.children[1], stLabel(n));
      setText('d2' + n, r.children[2], c.st === 'up' || c.st === 'nonet' || c.st === 'busy' ? `${(S.cpu ? S.cpu[n] : 0).toFixed(1)}%` : '—');
      setText('d3' + n, r.children[3], c.st === 'up' || c.st === 'nonet' ? fmtUp(S.t - c.since) : '—');
    }

    // buttons
    B.film.disabled = !S.power || S.booting;
    B.ep.disabled = !canEp();
    B.tv.disabled = !canWatch('tv');
    B.phone.disabled = !canWatch('phone');
    B.book.disabled = !canWatch('book');
    if (cardId) renderCard(false);
  }

  // ------------------------------------------------------------ loop
  let raf = 0, last = 0, visible = true, running = true;
  function frame(ts) {
    raf = 0;
    if (!running) return;
    const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
    last = ts;
    tick(dt); render(false);
    schedule();
  }
  function schedule() { if (!raf && running && visible && !document.hidden) raf = requestAnimationFrame(frame); }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting); last = 0; schedule();
  }) : null;
  io && io.observe(root);
  const onVis = () => { last = 0; schedule(); };
  document.addEventListener('visibilitychange', onVis);

  // layout switching
  const pick = () => (root.clientWidth >= 700 ? 'wide' : 'tall');
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { const n = pick(); if (n !== layoutName) { build(n); if (cardId) openCard(cardId); } }) : null;
  build(pick());
  ro && ro.observe(root);
  log('docker', 'all containers up. the Pi is idling');
  renderChips();
  schedule();

  return {
    reset() { S = freshState(); timers = []; packets = []; pktLayer.textContent = ''; B.plug.textContent = 'Pull the plug'; closeCard(); log('docker', 'all containers up. the Pi is idling'); renderChips(); },
    destroy() {
      running = false; raf && cancelAnimationFrame(raf);
      io && io.disconnect(); ro && ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      mq && mq.removeEventListener && mq.removeEventListener('change', onMQ);
      el.textContent = '';
    },
  };
}

export function autoMount(sel = '[data-homelab]') {
  return [...document.querySelectorAll(sel)].map((el) => mountHomelab(el));
}
