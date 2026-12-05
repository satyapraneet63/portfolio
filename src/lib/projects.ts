import { getCollection, type CollectionEntry } from 'astro:content';

// Accent colour per card. Series parts take the first colours in order
// (Touch 1 pink, 2 green, 3 cyan); everything else cycles the rest.
const SERIES_ACCENTS = ['var(--pink)', 'var(--green)', 'var(--cyan)'];
const OTHER_ACCENTS = ['var(--yellow)', 'var(--orange)', 'var(--purple)'];

export type Project = CollectionEntry<'projects'> & {
  n: number;              // figure number on the card
  accent: string;
  seriesSize?: number;    // how many parts the series has
  label: string;          // e.g. "Touch · part 1 of 3" or "Project"
};

// All published projects, newest first (live ones lead), undated last.
export async function getProjects(): Promise<Project[]> {
  const all = await getCollection('projects', (p) => !p.data.hidden);
  const time = (p: CollectionEntry<'projects'>) => p.data.date?.getTime() ?? -Infinity;
  all.sort((a, b) =>
    Number(b.data.status === 'live') - Number(a.data.status === 'live') ||
    time(b) - time(a) || a.data.title.localeCompare(b.data.title));

  const seriesSize: Record<string, number> = {};
  for (const p of all) if (p.data.series) seriesSize[p.data.series] = (seriesSize[p.data.series] ?? 0) + 1;

  let other = 0;
  return all.map((p, i) => {
    const s = p.data.series;
    const size = s ? seriesSize[s] : undefined;
    return {
      ...p,
      n: i + 1,
      accent: s && p.data.part
        ? SERIES_ACCENTS[(p.data.part - 1) % SERIES_ACCENTS.length]
        : OTHER_ACCENTS[other++ % OTHER_ACCENTS.length],
      seriesSize: size,
      label: s ? `${s} · part ${p.data.part ?? '?'} of ${size}` : 'Project',
    };
  });
}

// All parts of a project's series, in part order.
export function seriesOf(p: Project, all: Project[]) {
  if (!p.data.series) return [];
  return all.filter((q) => q.data.series === p.data.series).sort((a, b) => (a.data.part ?? 0) - (b.data.part ?? 0));
}

// Maturity labels for a project: its `stage`, plus "live" when it's ongoing.
export function badges(d: Project['data']): string[] {
  const out: string[] = [];
  if (d.status === 'live' && d.stage !== 'live') out.push('live');
  if (d.stage) out.push(d.stage);
  return out;
}
