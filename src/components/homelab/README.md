# Poke my homelab

Interactive diagram for the Home Server project page. No dependencies.

- `homelab.js`: the module. `mountHomelab(el, { reducedMotion })` returns `{ reset, destroy }`. `autoMount('[data-homelab]')` also exported. Styles are injected once; colours/fonts read the site's CSS vars (`--bg`, `--pink`, `--font-mono`…) with Monokai fallbacks.
- `Homelab.astro`: island wrapper (drop this folder into `src/components/homelab/`).
- `index.html`: standalone demo.

Picks its layout from its own width: wide (≥700px, diagram left to right) or tall (phones, top to bottom). Pauses when offscreen or the tab is hidden. Reduced motion: no travelling dots, edges light up instead. Every box is a keyboard-focusable button.

## What you can do
Request a film (Radarr → search → qBittorrent through Gluetun's tunnel → downloads/ → films/ → Jellyfin), let Sonarr grab a new episode, watch on TV (direct play) or phones (transcode; 3+ phones push the Pi past 80 °C and it throttles), listen on Audiobookshelf, cut the VPN mid-download (kill switch: packets pop at gluetun's wall), restart any container (restart gluetun and qBittorrent loses its borrowed network until you restart it too), pull the plug and watch Docker bring everything back.

## Real vs illustrative
Real (from the Home Server page): Pi 5, 1 TB SSD on a printed standoff, printed case, Docker, Portainer, Jellyfin, Sonarr, Radarr, qBittorrent through Gluetun, Audiobookshelf, symlinked media folders.
General tool behaviour (not checked against your compose file, which is private): Gluetun kill switch, shared-network gotcha on restart, qBittorrent waiting for gluetun on boot, Pi 5 has no hardware video encoder, throttling from ~80 °C.
Illustrative: all timings, temperatures, CPU numbers, uptimes, exact wiring. Films: Blender open movies + public domain; episodes: Blender's Caminandes. No IPs, hostnames, ports or domains.
