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

A scroll-driven CSS 3D cyberpunk city. Stops come in districts: work history (`src/employment/`, oldest first), featured projects, the three newest posts, then contact. It is not linked from the navigation.

- Markup and styles: `src/_includes/layouts/journey.html`. Behaviour: `src/scripts/journey.js`.
- The HTML is a plain list of cards; the script adds `.is-3d` and builds the towers. It stays plain without JavaScript, with reduced motion, or when a card is too tall for the screen.
- Neon signs are the technologies listed on the cards.
- Each job has a landmark building, chosen by `landmark:` in its front matter and drawn in `src/_includes/partials/landmarks.html` (fallback: `office`).
- A gate marks the entrance to each district. The minimap buttons jump between districts.
- Look-around follows the mouse, or phone tilt after the visitor taps "Tilt to look".
- No 3D library and no images. Keep it that way so the page stays light.
- The HUD shows each stop's `data-label` (a job's label is the first four characters of its `duration`); the minimap is built from `data-district`.

## Deployment

GitHub Actions: `pr-check.yml` lints and builds pull requests, `deploy-site.yml` deploys `master` to GitHub Pages. Cloudflare Workers Builds also builds each pull request and comments with a preview URL. The build rewrites the tracked file in `.cache/`; don't commit that change by accident.
