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

A scroll-driven CSS 3D cyberpunk city, not linked from the navigation. It is one continuous camera shot through a single world:

| District | Place                                                                                                         | Stops                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Work     | Street with a building per company; the camera turns to face each one                                         | `src/employment/`, oldest first                             |
| Projects | Server room inside Blue Square Monster HQ, at the end of the street; a drive per project slides out and opens | Featured projects; the rack labels list the whole portfolio |
| Writing  | Wall of TVs at the end of the server room; a channel per post                                                 | Three newest posts                                          |
| Contact  | The headset comes off, back at a desk with a monitor                                                          | Contact form, on the monitor                                |

- Markup: `src/_includes/layouts/journey.html`. Styles: `src/css/journey.css` (plain CSS, copied as is). Behaviour: `src/scripts/journey.js`.
- Scroll position only picks the target stop (`chooseTarget`). The move to it is timed (`advance`, `duration`), so the page never rests between two stops.
- `buildWorld` places everything and works out a camera pose per stop with `aim`. `cameraAt` moves between poses. `renderThings` hides what is out of range.
- The HTML is a plain list of cards; the script adds `.is-3d` and builds the world. It stays plain without JavaScript, with reduced motion, or when a card is too tall for the screen.
- A job's building is set in its front matter: `size:` from 1 (house) to 5 (skyscraper, relative to company size, default 3) and `landmark:` for the icon on its sign box, an SVG symbol in `src/_includes/partials/landmarks.html` (fallback `office`). Meta, Jam City and Polkadot (for Parity) are the companies' own logos; Nuri uses a bank on purpose.
- Give things thickness with `box`, never by stacking copies of a flat drawing: the gaps show as jagged edges.
- Drives have to match the rack grid: see `RACK` and `SLOT`.
- What is inside a drive is a block model in `models` in `journey.js`, picked with `exhibit:` in a project's front matter (fallback `crate`).
- The blue square monster is the owner's logo (`src/img/BSM.png`). Keep its shape and colour.
- Avoid panels that cut through each other in 3D: Safari can flicker. `opacity` or `filter` on an element with `preserve-3d` flattens it, so fade its children instead (see `--fade`).
- Tailwind scans the templates, so avoid class names it knows, such as `table`.
- The site has no server, so the contact form opens the visitor's email app with the message filled in.
- Look-around follows the mouse, or phone tilt after the visitor taps "Tilt to look".
- No 3D library, and no images except one small logo. Keep it that way so the page stays light.

## Deployment

GitHub Actions: `pr-check.yml` lints and builds pull requests, `deploy-site.yml` deploys `master` to GitHub Pages. Cloudflare Workers Builds also builds each pull request and comments with a preview URL. The build rewrites the tracked file in `.cache/`; don't commit that change by accident.
