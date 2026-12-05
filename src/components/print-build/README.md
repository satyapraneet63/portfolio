# Print a Benchy with your finger

Interactive figure for the 3D printing page. The site's 3DBenchy, sliced into 240 × 0.2 mm layers (two walls + alternating 45° infill, solid floors/tops), printed on a bed-slinger like the Ender 3 V2.

Play: drag up to print (slow = trace the nozzle path, fast = skim layers), drag down to un-print, sideways to turn, fling to keep it going. ▶ Print plays it (real speed / 10× / 100×). Filament swatches change colour from the current layer up (M600). Notes pop up at layer 1, hull, deck, roof, chimney, done.

- `print-build.js`: module, no deps, Canvas 2D. `mountPrintBuild(el, { src | data, caption, startLayer, filaments, reducedMotion })` → `{ play, pause, setLayer, setFilament, layer, destroy }`.
- `benchy-layers.json`: 350 KB (98 KB gzipped) layer paths, 0.05 mm ints.
- `slice_benchy.py`: regenerates it from the STL (`pip install trimesh shapely scipy networkx`; `python3 slice_benchy.py 3dbenchy.stl 0.2 out.json`). Any STL works.
- `PrintBuild.astro`: island wrapper. `index.html`: demo.
- `ringing-v1/`: the earlier input-shaper idea, set aside on 5 Dec.

Honest bits: paths are from this script, not Cura/Orca. Time is path length at 60 mm/s, so it underestimates a real print. Benchy is CC BY-ND by Creative Tools (credited in the caption).
Perf: ~16 ms median frames on a 4×-throttled phone; turning uses a lighter draw, then sharpens.
