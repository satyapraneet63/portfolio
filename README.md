# satya.praneet.uk

Personal portfolio, built with [Astro](https://astro.build). Deployed by
GitHub Actions (`.github/workflows/deploy.yml`) to GitHub Pages for now;
hosting moves to Cloudflare later.

## Working on it

```sh
npm install      # once, after cloning (installs into node_modules/ only)
npm run dev      # live preview at http://localhost:4321, reloads on save
npm run build    # full build into dist/, fails loudly on broken front matter
```

## Where things live

| You want to edit… | File(s) |
|---|---|
| A project, old or new (Puffball, 3D printing, …). `series:`/`part:` group the Touch chapters | `src/content/projects/` |
| A dated notebook entry (new file per entry, `YYYY-MM-DD-title.md`) | `src/content/notebook/` |
| About, Art, No Fixed Point, Interests, Résumé, Contact, Home | `src/pages/*.md` |
| Home page headline over the live front door | front matter of `src/pages/index.md` |
| The live front door itself (self-contained; delete the folder + one line in `src/layouts/HomeLayout.astro` to remove) | `src/components/front-door/` |
| Top navigation, social links, site title | `src/data/site.ts` |
| Sidebar cross-links between pages | `src/data/relationships.json` |
| Colours, fonts, layout | `src/styles/` (`_variables.scss` holds the palette, `global.scss` the lab-notebook look) |
| Code-block colours | `src/styles/code-theme.json` |
| Images, 3D models, PDFs | `public/assets/` (served at `/assets/...`) |
| Old addresses that forward to new ones | `redirects` in `astro.config.mjs` |

The allowed front-matter fields for each kind of page are listed in
`src/content.config.ts`.

## Toolkit (for `.mdx` files)

- `<Sidenote n="1">aside</Sidenote>` — margin note, inline in a paragraph.
- `<CodeCompare>` — explanation beside code; see `src/components/CodeCompare.astro`.
- `<Figure src="/assets/img/x.png" caption="..." />` — captioned image.
- STL viewer — add `model: file.stl` (in `public/assets/models/`) to a notebook
  entry's front matter.

Import a component at the top of the `.mdx` file, as `projects/website.mdx` does.
