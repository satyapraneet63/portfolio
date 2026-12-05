// Resolves the cross-link keys in src/data/relationships.json to titles and
// addresses. A key is either a section (see SECTIONS in src/data/site.ts) or
// the `key:` front-matter value of a Markdown page in src/pages/.
import relationships from '../data/relationships.json';
import { SECTIONS } from '../data/site';

type PageModule = { frontmatter: { key?: string; title?: string }; url?: string };
type Group = { heading: string; links: string[] };

// Loaded lazily (at render time, not import time): the pages themselves use
// this file via PageLayout, so an eager import would be circular.
const pageLoaders = import.meta.glob<PageModule>('../pages/*.md');

async function keyMap() {
  const byKey: Record<string, { title: string; href: string }> = { ...SECTIONS };
  for (const load of Object.values(pageLoaders)) {
    const mod = await load();
    const { key, title } = mod.frontmatter;
    if (key && title && mod.url) byKey[key] = { title, href: `${mod.url}/` };
  }
  return byKey;
}

export async function relatedGroups(key?: string) {
  const groups = key ? ((relationships as Record<string, Group[]>)[key] ?? []) : [];
  if (groups.length === 0) return [];
  const byKey = await keyMap();
  return groups
    .map((g) => ({ heading: g.heading, links: g.links.map((k) => byKey[k]).filter(Boolean) }))
    .filter((g) => g.links.length > 0);
}
