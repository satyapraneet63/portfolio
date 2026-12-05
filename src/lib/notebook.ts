import { getCollection } from 'astro:content';

// All notebook entries, newest first.
export async function getNotebook() {
  const entries = await getCollection('notebook');
  return entries.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
