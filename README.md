# The Vault

A browser for a private archive of live concert video: nearly thirteen hundred recordings —
festival sets, TV appearances, pro-shot and audience tapes, documentaries — each with its date,
venue, setlist, technical details and up to four stills taken from the footage. It is built for
video traders (`docs/ux-research/`). There is no backend: the site is static and all show data is
one JSON file.

**Live:** https://karl0s.github.io/digital-vault/

## What it does

- **Browse** the whole collection, or work through the A–Z artist directory.
- **Filter** by year, country, event, pro-shot or audience, quality, PAL/NTSC, length, setlist or
  what's new.
- **Search** by artist, song, venue or date in any format; abbreviations like RATM and terms like
  "hd" or "pal" work too. Results are grouped into artists, shows and songs, with a "Did you mean"
  for a misspelt name.
- **Compare copies** of one show side by side: source and broadcaster, frame rate, bitrate, size.
- **List and export:** results switch to a dense list and download as a spreadsheet (CSV).
- **Share:** every show has a link of its own that previews it when pasted.
- **Badges:** recent additions are marked New, and copies not for trade NFT.
- **The wordmark** melts into a heat-map under the cursor (mouse only; the logo itself is
  unchanged).
- **On a phone:** shows come two to a row, every filter is in one sheet, the A–Z list has a letter
  index, a show's stills swipe, and Back steps through searches and artists.

## Tech stack

React 18 + TypeScript · Vite 6 · Tailwind CSS v4 · `motion` (animation) · zustand (filter
state, synced to the URL) · base-ui (popovers, the phone's filter sheet) · MiniSearch (search) ·
sharp (card thumbnails, built at deploy time).

## Run it

Needs Node 20 or newer; the data check also needs Python 3.

```bash
npm install
npm run dev        # http://localhost:5173/digital-vault/
```

UI experiments live in `_playground/` and are served at `/playground` by `npm run dev` only —
they are never part of a build.

## Build and check

```bash
npm run build                     # static site in dist/ (never committed)
npm run check                     # type-check, performance guard rails, URL/facet/store/brush/search/show-page tests
npm run perf                      # times Browse and the show drawer in headless Chromium
python3 scripts/health-check.py   # data integrity: dates, images, manifest, setlists, artist names, added dates, no taper names
```

`npm run perf` needs a headless Chromium (`npx playwright install chromium`).

## Deploy

Push to `main`. GitHub Actions (`.github/workflows/deploy.yml`) runs the health check and
`npm run check`, then builds and publishes `dist/` to GitHub Pages. If a check fails nothing
is deployed and the live site keeps the previous version.

## Data

`public/shows.json` is the source of truth: a flat, hand-curated array of show records.
Stills live in `public/images/` as `{ChecksumSHA1}_01.jpg` … `_04.jpg`, listed in
`public/image-manifest.json`. The build derives what the site actually loads — a trimmed show
list, the notes separately, 640px WebP card thumbnails, and a page per show for link previews —
so none of that is edited by hand.

## Performance

Measured on 2026-12-11, on a first visit with an empty cache:

- **Laptop:** the page paints in 0.35 s and the first shows' stills are in by 0.7 s. A show's
  drawer opens in about 30 ms, with 1,277 cards on the page behind it.
- **Slow phone** (fast 4G, processor slowed four times): the page paints in 0.85 s and the largest
  still in 3.2 s.
- **Weight:** 178 KB of JavaScript, 405 KB of show data and 86 KB of fonts (gzipped), then about
  35 KB a card. The landing page is 1.1 MB on a phone and 1.5 MB on a laptop. The wordmark's
  hover is 8 KB more, fetched once the page is idle and only where there is a mouse.

`npm run perf` re-measures the drawer and the scroll and fails on a regression; the rules that
keep it this way are in `CLAUDE.md` (Front-end performance).

## Repository layout

| Path | What it holds |
|---|---|
| `App.tsx`, `main.tsx`, `components/`, `src/`, `styles/` | The site |
| `public/` | Show data, stills and fonts, copied into the build |
| `scripts/` | The health check, the `npm run check` suite, the benchmark and the build plugins |
| `tools/` | The owner's local tools for curating the data; none of them ship |
| `docs/` | The front-end guide (`frontend.md`) and the UX research (`ux-research/`) |
| `_playground/` | UI experiments, dev only |
| `.claude/` | The project's own Claude Code skills and commands |

## What is published, and what is not

- **The site** is `dist/` and nothing else. Working notes and the drive's folder and file names
  are stripped from every published file at build time, and `npm run check` stops the deploy if
  one gets through.
- **This repository** is public too. No taper or uploader is named in it: no names, handles,
  contacts, links or tracker names (the health check blocks a push that carries one). The owner's
  own records sit in `private/`, which git ignores, as it does scan outputs, databases, env files
  and keys.
- **Visitors** are not tracked: no analytics, no cookies or browser storage, no accounts, and no
  request to any third party — the fonts are self-hosted.

## More documentation

- [`CLAUDE.md`](CLAUDE.md) — conventions, the data model, workflows and the performance rules.
- [`docs/frontend.md`](docs/frontend.md) — front-end architecture and UI patterns.
- [`docs/ux-research/`](docs/ux-research/) — the trader persona, test plan, findings and the
  phone audit with its case study notes.
