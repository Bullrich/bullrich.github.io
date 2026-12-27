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

A 3D cyberpunk city. The way in is a button in the homepage hero, shown to desktop visitors only (`.city-button` in `tailwind.css`). It is one continuous camera shot through a single world:

| District | Place                                                                                                         | Stops                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Work     | Street with a building per company; the camera turns to face each one                                         | `src/employment/`, oldest first                             |
| Projects | Server room inside Blue Square Monster HQ, at the end of the street; a drive per project slides out and opens | Featured projects; the rack labels list the whole portfolio |
| Writing  | Wall of TVs at the end of the server room; one comes forward per post                                         | Three newest posts                                          |
| Contact  | The headset comes off, back at a desk with a monitor                                                          | Contact form, on the monitor                                |

Files:

- `src/_includes/layouts/journey.html`: the content, as a plain list of cards. `src/css/journey.css` styles it (plain CSS, copied as is).
- `src/scripts/journey.js`: page logic. The page is locked (`lock`): it fills the screen and doesn't scroll, and one swipe, scroll or key press is one stop (`step`). The move is timed (`advance`, `duration`), so it never rests between two stops. `placeCamera` sets a pose per stop and `cameraAt` moves between them.
- `src/scripts/journey-world.js`: what is in the world, as shapes: buildings, icons, server room, TVs, headset.
- `src/scripts/journey-gl.js`: a small WebGL2 renderer: matrices, `Mesh` (box, extrude, ribbon, disc), a text texture and the shaders.
- `src/_includes/partials/landmarks.html`: flat drawings for the desk and shelf at the end, which are HTML.

Things to know:

- The city was first built from CSS 3D panels. Safari sorts those unreliably (faces show through each other, things pop), so keep 3D in the canvas.
- It falls back to the plain list without JavaScript or WebGL2, with reduced motion, or on a very low screen such as a phone on its side. That list scrolls normally and has the title and footer.
- A job's building is set in its front matter: `size:` from 1 (house) to 5 (skyscraper, by company size, default 3) and `landmark:` for the icon, a function in `icons` in `journey-world.js` (fallback `office`). `monster` is the owner's own logo (`src/img/BSM.png`); keep its shape and colour. Meta, Jam City and Polkadot (for Parity) follow the real logos; Nuri uses a bank on purpose.
- What is inside a drive is a function in `exhibits`, picked with `exhibit:` in a project's front matter (fallback `crate`). Drives have to match the rack grid: see `RACK` and `SLOT`.
- The loading screen (`data-boot` in the template, `renderBoot` in `journey.js`) is timed, not a real download bar. Its counts and names come from the collections. An inline script shows it before the modules load. A swipe, tap or key skips it. `reveal` then sweeps the city from outlines to colour, in the fragment shader.
- The two lenses the view closes into (`placeLenses`) have to line up with those of `headset` in `journey-world.js`.
- The TV that comes forward has to line up with the HTML card that replaces it: see `featureStates`.
- No library and no image files. Keep it that way so the page stays light.
- The site has no server, so the contact form opens the visitor's email app with the message filled in.
- Look-around follows the mouse, or phone tilt after the visitor taps "Tilt to look".
- The minimap is built from `data-district`; the big label is each stop's `data-label`.

## Share previews

`src/_includes/partials/metadata.html` writes the share tags. A page can set `shareImage` and `shareImageAlt` in its front matter; the homepage, posts, projects and jobs get a generated image. Addresses in these tags must be absolute. `src/img/journey-share.jpg` (1200 by 630) is a capture of the city with a title on top, not made by the build, so redo it if the city changes a lot.

## Deployment

GitHub Actions: `pr-check.yml` lints and builds pull requests, `deploy-site.yml` deploys `master` to GitHub Pages. Cloudflare Workers Builds also builds each pull request and comments with a preview URL. The build rewrites the tracked file in `.cache/`; don't commit that change by accident.
