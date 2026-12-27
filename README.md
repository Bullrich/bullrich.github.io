# Personal portfolio

[![GitHub Pages deploy](https://github.com/Bullrich/bullrich.github.io/actions/workflows/deploy-site.yml/badge.svg?event=push)](https://github.com/Bullrich/bullrich.github.io/actions/workflows/deploy-site.yml)

Personal portfolio website showcasing my work, blog posts, and professional experience. Built with [Eleventy](https://www.11ty.dev/) and styled with **Tailwind CSS V4** in a bold **neobrutalist** design with brand colors (blue `#0d1b2a` and orange `#f95738`).

**Features**: Portfolio projects, blog (with CodingBull integration), certifications, work history, and social links with QR code.

## Journey

`/journey` is a full-screen 3D cyberpunk city, one swipe or scroll per stop, with a street for work history, a server room for projects, a wall of TVs for writing and a contact form, drawn with a small WebGL renderer and no library. Visitors who prefer reduced motion get a plain list.

## Setup

Requires Node 20 or later.

```bash
npm ci
npm start       # local server with reload
npm run build   # production output in dist/
```

## Blog Integration

This site integrates blog posts from [CodingBull](https://codingbull.dev) alongside local blog posts. CodingBull posts are fetched via RSS feed and displayed chronologically with a distinctive banner, linking to the original articles on codingbull.dev.

## Setup

```sh
npm ci
npm start      # local server with reload
npm run build  # writes dist/
```

## Deployment

A push to `master` deploys `dist/` to GitHub Pages (`.github/workflows/deploy-site.yml`) and to Cloudflare Workers Builds, which runs `npm run build` and then `npx wrangler deploy` using `wrangler.jsonc`.

### Design

Figma: [Portfolio Project](https://www.figma.com/file/higsulXOZesYi9BLQPTUUa/Portfolio)
