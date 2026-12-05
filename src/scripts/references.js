// Linked references. Finds the page's reference list (a "References"
// <details> or heading followed by a list) and turns author-year citations
// in the text, like "(Huisman, 2017)", into links to their entry. Each entry
// gets a ↩ back to where it was first cited. Text is never changed, only linked.
const prose = document.querySelector('.prose');
const list = prose && findList(prose);
if (list) link(prose, list);

function findList(root) {
  for (const d of root.querySelectorAll('details')) {
    if (/references/i.test(d.querySelector('summary')?.textContent ?? '')) return { box: d, items: d.querySelectorAll('li') };
  }
  for (const h of root.querySelectorAll('h2, h3')) {
    const next = h.nextElementSibling;
    if (/references/i.test(h.textContent) && next?.matches('ul, ol')) return { box: next, items: next.querySelectorAll('li') };
  }
  return null;
}

function link(root, { box, items }) {
  const refs = [...items].map((li, i) => {
    const surname = li.textContent.split(/,|\s\(/)[0].trim();
    const year = li.textContent.match(/\b(?:19|20)\d{2}\b/)?.[0];
    li.id ||= `ref-${i + 1}`;
    return { li, surname, year, back: null };
  }).filter((r) => r.surname && r.year);
  if (!refs.length) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (box.contains(n) || n.parentElement.closest('a, code, pre, summary, .note, .sidebar')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (/\b(?:19|20)\d{2}/.test(n.textContent)) nodes.push(n);

  let count = 0;
  for (const node of nodes) {
    const text = node.textContent, frag = document.createDocumentFragment();
    let last = 0, changed = false;
    for (const m of text.matchAll(/\(([^()]*?\b(?:19|20)\d{2}[a-z]?[^()]*?)\)/g)) {
      let pos = m.index + 1;                        // inside the bracket
      for (const part of m[1].split(';')) {
        const ref = refs.find((r) => part.includes(r.surname) && part.includes(r.year));
        if (ref) {
          const start = pos + (part.length - part.trimStart().length), end = pos + part.trimEnd().length;
          frag.append(text.slice(last, start));
          const a = document.createElement('a');
          a.href = `#${ref.li.id}`; a.className = 'cite'; a.id = `cite-${++count}`;
          a.textContent = text.slice(start, end);
          frag.append(a);
          last = end; changed = true;
          if (!ref.back) {
            ref.back = a.id;
            const b = document.createElement('a');
            b.href = `#${a.id}`; b.className = 'cite-back'; b.textContent = '↩'; b.setAttribute('aria-label', 'Back to the text');
            ref.li.append(' ', b);
          }
        }
        pos += part.length + 1;
      }
    }
    if (!changed) continue;
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
  // Following a citation opens a folded reference list.
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a.cite');
    if (a && box.tagName === 'DETAILS') box.open = true;
  });
}
