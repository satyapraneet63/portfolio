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
    // draft: true = work in progress: published, with a WIP label on the page.
    draft: z.boolean().default(false),
    summary: z.string().optional(),
    updated: z.coerce.date().optional(),
    statusNote: z.string().optional(),    // free text, e.g. "Submitted 2 Dec 2026"
    course: z.string().optional(),        // module / course it was for
    kind: z.string().optional(),          // e.g. "Team project"
    role: z.string().optional(),          // what I did
    team: z.array(z.object({ name: z.string(), role: z.string().optional() })).default([]),
    stack: z.array(z.string()).default([]),
    lenses: z.object({ quantitative: z.string().optional(), qualitative: z.string().optional() }).optional(),
    tags: z.array(z.string()).default([]),
    // An interactive module shown under the title. Known: "puffball-v1",
    // "homelab", "print-build", "crossover" (each is one folder in src/components/).
    interactive: z.enum(['puffball-v1', 'homelab', 'print-build', 'crossover']).optional(),
    // Maturity label: how finished it is. Shown on its card and page.
    stage: z.enum(['sketch', 'prototype', 'tested', 'live']).optional(),
    // Optional short word under a section's § number, keyed by heading id
    // (the heading in lower case, spaces as hyphens), e.g.
    //   sections: { the-squeeze-sensor: "tested" }
    sections: z.record(z.string(), z.string()).default({}),
  }),
});

export const collections = { notebook, projects };
