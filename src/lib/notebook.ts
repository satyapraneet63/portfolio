import { getCollection } from 'astro:content';

// All notebook entries, newest first.
export async function getNotebook() {
  const entries = await getCollection('notebook');
  return entries.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

// Visible Before-the-MSc projects, in `order`, then by title.
export async function getProjects() {
  const projects = await getCollection('before-msc', (p) => !p.data.hidden);
  return projects.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}
