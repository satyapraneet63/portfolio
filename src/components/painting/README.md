# Painting interaction: pull a colour out

Tap any colour on "Whirling in Rags" with the dropper. It lands in a 10-colour palette measured from the photo, and the rest of the wall dims so you can see where that colour lives and how much it covers.

Rule (Satya, 5 Dec): the artwork is never generated, repainted or simulated. The photo is shown as it is. The only thing drawn over it is the dropper's temporary dimming.

- `painting.js`: the module, no dependencies, WebGL1. `mountPainting(el, opts)` returns `{ reset, setLayer, setTool('look'|'knife'|'dropper'), setMotion(bool), destroy }`.
- opts: `src` (required), `alt`, `swatches` (default 10), `finishLabel`, `stages`, `radius`, `sound` (false).
- `stages` (optional): up to 3 REAL progress photos, newest first, `[{ src, label }]`, shot from the same spot and cropped to line up with `src`. Only when these are given does a palette knife appear that scrapes back to them, plus a slider. Without them that mode is hidden completely.
- `mural.jpg`: cropped from `public/assets/img/mural.JPEG`, 1600px, EXIF stripped.
- `index.html`: demo page.

Touch: on phones it starts in "look" so swipes still scroll the page; tapping the wall picks up the dropper and picks that colour. Sound off by default. Reduced motion: no flying swatches.

Astro: copy `painting.js` to `src/scripts/`, add `<div id="painting"></div>` to the Art page and a `<script>` that imports and mounts it with `src` pointing at the cropped, EXIF-free jpg.
