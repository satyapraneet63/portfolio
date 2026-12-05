// Margin notes (<Sidenote>). Wide screens: the note floats in the right
// margin beside its sentence, and pointing at either one lights both.
// Narrow screens: notes stay folded; tap the small number to open one.
// Bundled only onto pages that use a <Sidenote>.
const WIDE = matchMedia('(min-width: 980px)'); // keep in sync with $wide in _variables.scss

for (const mk of document.querySelectorAll('.mk[aria-controls]')) {
  const note = document.getElementById(mk.getAttribute('aria-controls'));
  if (!note) continue;
  const lit = (on) => { mk.classList.toggle('lit', on); note.classList.toggle('lit', on); };
  for (const el of [mk, note]) {
    el.addEventListener('pointerenter', () => lit(true));
    el.addEventListener('pointerleave', () => lit(false));
  }
  mk.addEventListener('click', () => {
    if (!WIDE.matches) {
      const open = note.classList.toggle('open');
      mk.setAttribute('aria-expanded', String(open));
      return;
    }
    lit(true);
    note.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    setTimeout(() => lit(false), 1400);
  });
}
WIDE.addEventListener('change', () => {
  for (const n of document.querySelectorAll('.note.open')) n.classList.remove('open');
  for (const m of document.querySelectorAll('.mk[aria-expanded]')) m.setAttribute('aria-expanded', 'false');
});
