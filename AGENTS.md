# AGENTS.md

Javier Bullrich's personal site (https://bullrich.dev): a static site built with Eleventy 3 and Tailwind CSS v4, in a neobrutalist style (navy and orange).

## Commands

- `npm ci` installs, `npm start` serves with reload, `npm run build` writes `dist/`.
- `npm run lint` / `npm run format` run Prettier.
- There are no automated tests. Check pages in a browser at phone and desktop widths.

## Layout

- `.eleventy.js`: collections, filters, image shortcode, Tailwind build. Input `src/`, output `dist/`.
- `src/*.md`: one file per page; each picks a layout in `src/_includes/layouts/`.
- `src/employment/`, `src/portfolio/`, `src/blog/`: content collections.
- `src/_data/`: site and social data, plus `codingbull.js`, which fetches posts from the CodingBull RSS feed (see `docs/codingbull-integration.md`).
- `src/css/tailwind.css`: theme tokens and shared styles.
- `src/scripts/`: client-side JavaScript, copied as is.

## Journey page (`/journey`)

A scroll-driven CSS 3D trip through `src/employment/`, oldest first. It is not linked from the navigation.

- Markup and styles: `src/_includes/layouts/journey.html`. Behaviour: `src/scripts/journey.js`.
- The HTML is a plain timeline; the script adds `.is-3d`. It stays plain without JavaScript, with reduced motion, or when a card is too tall for the screen.
- No 3D library. Keep it that way so the page stays light.
- The year counter is the first four characters of each job's `duration`.

## Deployment

GitHub Actions: `pr-check.yml` lints and builds pull requests, `deploy-site.yml` deploys `master` to GitHub Pages. The build rewrites the tracked file in `.cache/`; don't commit that change by accident.
