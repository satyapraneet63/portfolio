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
    // Optional: links the entry to a Before-the-MSc project page, e.g. [website].
    categories: z.array(z.string()).default([]),
    // Optional 3D model (file in public/assets/models/) shown with the STL viewer.
    model: z.string().optional(),
    model_attribution: z.string().optional(),
    model_preview: z.string().optional(), // file in public/assets/img/
    image: z.string().optional(),         // file in public/assets/img/
  }),
});

// Pre-MSc projects (3D printing, home server, ...). One file per project.
const beforeMsc = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/before-msc' }),
  schema: z.object({
    title: z.string(),
    image: z.string().optional(),
    // Lower numbers are listed first.
    order: z.number().default(100),
    // true = page is kept but not listed or built (parked).
    hidden: z.boolean().default(false),
  }),
});

// MSc chapters. One file per chapter.
const chapters = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/chapters' }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    order: z.number(),
    status: z.enum(['draft', 'live', 'done']).default('draft'),
    image: z.string().optional(),
  }),
});

export const collections = { notebook, 'before-msc': beforeMsc, chapters };
