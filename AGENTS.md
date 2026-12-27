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

A scroll-driven CSS 3D cyberpunk city, not linked from the navigation. Each district is its own scene:

| District | Scene                                                                    | Stops                                                   |
| -------- | ------------------------------------------------------------------------ | ------------------------------------------------------- |
| Work     | Street with a landmark per job                                           | `src/employment/`, oldest first                         |
| Projects | Workshop hall, entered through a shop front, with an exhibit per project | Featured projects; the shelves list the whole portfolio |
| Writing  | Café table seen from above; front pages spin in and pile up              | Three newest posts                                      |
| Contact  | The headset comes off, back at a desk with a monitor                     | Contact form, on the monitor                            |

- Markup: `src/_includes/layouts/journey.html`. Styles: `src/css/journey.css` (plain CSS, copied as is). Behaviour: `src/scripts/journey.js`.
- Scroll position only picks the target stop (`chooseTarget`). The move to it is timed (`advance`), so the page never rests between two stops.
- The HTML is a plain list of cards; the script adds `.is-3d` and builds the scenes. It stays plain without JavaScript, with reduced motion, or when a card is too tall for the screen.
- Drawings are SVG symbols in `src/_includes/partials/landmarks.html`. A job picks one with `landmark:` in its front matter (fallback `office`), a featured project with `exhibit:` (fallback `crate`). The script stacks copies to give them thickness.
- `opacity` or `filter` on an element with `preserve-3d` flattens it. Fade its children instead (see `--fade`).
- Tailwind scans the templates, so avoid class names it knows, such as `table`.
- The site has no server, so the contact form opens the visitor's email app with the message filled in.
- Look-around follows the mouse, or phone tilt after the visitor taps "Tilt to look".
- No 3D library and no images. Keep it that way so the page stays light.

## Deployment

GitHub Actions: `pr-check.yml` lints and builds pull requests, `deploy-site.yml` deploys `master` to GitHub Pages. Cloudflare Workers Builds also builds each pull request and comments with a preview URL. The build rewrites the tracked file in `.cache/`; don't commit that change by accident.
