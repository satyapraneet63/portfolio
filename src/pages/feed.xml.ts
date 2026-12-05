// /feed.xml — RSS feed of notebook entries (same address as the old Jekyll feed).
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getNotebook } from '../lib/notebook';
import { SITE } from '../data/site';

export async function GET(context: APIContext) {
  const entries = await getNotebook();
  return rss({
    title: `${SITE.title}: Notebook`,
    description: SITE.description,
    site: context.site!,
    items: entries.map((e) => ({
      title: e.data.title,
      pubDate: e.data.date,
      link: `/notebook/${e.id}/`,
    })),
  });
}
