// Astro site configuration.
// Docs: https://docs.astro.build/en/reference/configuration-reference/
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import codeTheme from './src/styles/code-theme.json' with { type: 'json' };

// After a build, removes <!-- HTML comments --> from every page, so TODO
// notes written as comments in Markdown never reach the published site.
// (They still show in the page source during `npm run dev`.)
const stripHtmlComments = {
  name: 'strip-html-comments',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const walk = async (d) => {
        for (const e of await readdir(d, { withFileTypes: true })) {
          const p = join(d, e.name);
          if (e.isDirectory()) await walk(p);
          else if (e.name.endsWith('.html')) {
            const html = await readFile(p, 'utf8');
            const out = html.replace(/<!--[\s\S]*?-->/g, '');
            if (out !== html) await writeFile(p, out);
          }
        }
      };
      await walk(fileURLToPath(dir));
    },
  },
};

export default defineConfig({
  site: 'https://satya.praneet.uk',

  integrations: [mdx(), sitemap(), stripHtmlComments],

  markdown: {
    // Code blocks are coloured at build time (no JavaScript sent to visitors).
    // Colours: src/styles/code-theme.json (the site's own Monokai palette).
    shikiConfig: { theme: codeTheme },
  },

  // Old Jekyll addresses -> new pages, so links already shared keep working.
  // Each one becomes a tiny page that forwards the visitor on.
  redirects: {
    '/who-i-am': '/about/',
    '/log': '/projects/',
    '/log/3d-printing': '/projects/3d-printing/',
    '/log/home-server': '/projects/home-server/',
    '/log/electronics': '/projects/electronics/',
    '/log/ventures': '/projects/ventures/',
    '/log/website': '/projects/website/',
    '/log/creative-robotics': '/projects/',
    '/log/website/2026-07-26-stl-viewer-pipeline-test': '/notebook/2026-07-26-stl-viewer-pipeline-test/',
    '/log/website/2026-08-01-header-float-fix': '/notebook/2026-08-01-header-float-fix/',
  },
});
