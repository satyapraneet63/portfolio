// Content collections: each folder under src/content/ is a "collection" of
// Markdown files. The schema below lists the front-matter fields each file
// may have; a typo'd or missing required field fails the build with a clear
// message instead of silently rendering a broken page.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Dated notebook entries. One file per entry, named YYYY-MM-DD-some-title.md.
const notebook = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/notebook' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    // Optional: links the entry to a project page by its file name, e.g. [website].
    categories: z.array(z.string()).default([]),
    // Optional 3D model (file in public/assets/models/) shown with the STL viewer.
    model: z.string().optional(),
    model_attribution: z.string().optional(),
    model_preview: z.string().optional(), // file in public/assets/img/
    image: z.string().optional(),         // file in public/assets/img/
    summary: z.string().optional(),       // one line shown in timelines
  }),
});

// Projects: everything, old and new, treated the same. One file per project.
// Listed newest first by `date`; undated projects go at the end.
const projects = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),      // one line under the title and on its card
    date: z.coerce.date().optional(),     // roughly when it started; sets the order
    when: z.string().optional(),          // shown as written, e.g. "25 Oct – 4 Dec 2026"
    status: z.enum(['draft', 'live', 'done']).default('draft'), // 'live' shows a badge
    // A series groups projects that read in order, e.g. series: Touch, part: 1
    series: z.string().optional(),
    part: z.number().optional(),
    code: z.string().url().optional(),    // link to the repo
    with: z.string().optional(),          // collaborators / credits
    // Card picture and link preview: a file in public/assets/img/. Without
    // one, the card shows a small drawn figure (src/components/ProjectFigure.astro).
    image: z.string().optional(),
    hidden: z.boolean().default(false),   // true = kept in the folder but not published
  }),
});

export const collections = { notebook, projects };
