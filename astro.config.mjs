// Astro site configuration.
// Docs: https://docs.astro.build/en/reference/configuration-reference/
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import codeTheme from './src/styles/code-theme.json' with { type: 'json' };

export default defineConfig({
  site: 'https://satya.praneet.uk',

  integrations: [mdx(), sitemap()],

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
