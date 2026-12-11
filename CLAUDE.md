# The Vault — Claude Project Guide

## What this project is
A personal archive and browser for a private collection of concert video recordings.
Live site: https://karl0s.github.io/digital-vault/

React 18 + Vite 6 SPA (Tailwind v4, `motion`, zustand, base-ui, MiniSearch). All show data is one
flat JSON file (`public/shows.json`); images are static files in `public/images/`. No backend.

---

## Repository layout

```
public/
  shows.json            ← master show data (source of truth, hand-curated)
  image-manifest.json   ← maps checksum → available image slot indices
  images/               ← {checksum}_01.jpg … _04.jpg per show
  images/temp-images/   ← staging for hand-taken stills (gitignored; empty after every task)
  fonts/                ← self-hosted woff2 (fonts/README.md)

App.tsx                 ← root: the one page (Featured, artist list, results), search input, drawer state
main.tsx                ← entry; DEV-only playground gate
components/             ← cards, grids, ShowList (the list layout), ShowDrawer, ArtistDirectory, LetterIndex (phones), HeroSearch, FeaturedRows
  CloseButton.tsx       ← shared close button — use this for ALL close buttons
  shell/                ← AppShell, MobileTabBar (no sidebar or top bar since 2026-10-13)
  filters/              ← FilterBar, FilterSheet (phones), FacetPopover, MoreFiltersPopover, YearRangePopover, YearHistogram
  logos/                ← HalationLogo (the wordmark), ThermalLogo + thermalEngine (its hover: letters melt under the cursor; _playground/branding/logo.md)
src/
  hooks/                ← useShows (data + getNotes + getImageUrl), useBrowseResults, useSearchEngine, useDebounce, useSwipePager (the image viewer's swipe)
  store/filters.ts      ← zustand filter store, synced to the URL
  lib/                  ← url.ts (canonical URL state, EVENT_GROUPS), specs.ts (specs in traders' words: quality, codecs, lengths, dates), specFilters.ts (More filters' options), csv.ts (the results as a spreadsheet), added.ts (what's new), copies.ts (a show's other recordings), layout.ts (the one content width), portraits.ts (artist tile picks), hoverPreload.ts (cards' hover stills), brush.ts, motion.ts, cn.ts
  search/               ← searchIndex.ts (MiniSearch, field prefixes; free text grouped artist/show/song, Did you mean), facets.ts (filter, count, sort), dates.ts (dates as traders type them), aliases.ts (other names a show answers to)
styles/globals.css      ← Tailwind entry, global CSS and the breakpoints (imported by main.tsx)
dist/                   ← BUILD OUTPUT — never commit this, CI owns it
docs/
  frontend.md           ← front-end architecture and UI patterns — read before any UI change
  ux-research/          ← trader persona, participants, journeys, test plan, findings report (2026-10-16), mobile audit and its case study notes (2026-11-08; evidence/mobile/ keeps the reports, scripts and screenshots — never delete), and the Browse design spec of 2026-10-05 (browse-redesign-spec.md, superseded — design history)
tools/
  add-temp-images.py    ← temp-images → slots + manifest, verified (see Temp images workflow)
  show-editor/          ← Karl's metadata editor; build.py renders index.html (gitignored)
  artist-portraits/     ← picker for the artist tiles' pictures; build.py renders ~/VaultShots/reports/artist-portraits.html
  missing-setlists/     ← every show with no setlist + twins that have one; build.py renders ~/VaultShots/reports/missing-setlists.html
  setlist-research/     ← the web research for shows with no setlist: report.py renders ~/VaultShots/reports/setlists-report.html (info files, twins, the checklist), review.py renders setlist-research.html (agents' results, add or leave); apply_report.py / apply_review.py write Karl's picks
  taper-redaction/      ← removes tapers' names, contacts and links from shows.json; apply.mjs captures them to private/ first (see Tapers are never named)
  drive-scan/           ← reads each record's own files on Live Music (scan.py, hashfind.py), reviews (page.py, sizes.py) and adds the specs (apply.py); read-only on the drive
  broadcaster/          ← drafts each pro-shot record's channel from its own sidecar, folder or programme, beside every still for the logo (build.py → ~/VaultShots/reports/broadcaster.html); apply.py writes Karl's picks
  favicon/              ← build.py writes public/favicon.svg, favicon.ico and apple-touch-icon.png: the wordmark's V and glow (owner's pick, 2026-11-06; _playground/branding/logo.md)
scripts/
  health-check.py       ← integrity validator (pre-push hook, and the deploy)
  audit-*.py            ← read-only audits: image geometry, aspect vs source, sidecar setlists
  consistency-audit.py  ← read-only: same festival or same show recorded with different venue/city/country
  check-*.ts, check-perf.mjs, search-precision.ts ← the `npm run check` suite (see Checks)
  perf/bench.mjs        ← measures Browse + drawer in headless Chromium (npm run perf)
  thumbs.mjs            ← card thumbnails, built into dist/thumbs/
  site-data.mjs         ← shows-lite.json + show-notes.json, derived from shows.json at build
  vite-plugin-*         ← wire thumbs.mjs, site-data.mjs and show-pages.ts into vite.config.ts
  show-pages.ts         ← a page per show for link previews, and 404.html (npm run check:pages)
  setlist-removals-approved.json ← deliberate setlist removals the health check accepts
  collection-at-launch.json ← the ShowIDs before AddedOn began (2026-10-16): no AddedOn needed
  check-taper.mjs       ← blocks tapers' names, contacts, links and tracker names in shows.json (run by the health check)
  taper-names.sha1.json ← hashes of known handles, for check-taper.mjs (the names themselves stay in private/)
private/                ← Karl's own records, gitignored, never committed: taper contacts captured before redaction, the original drive scans (data-pipeline-scans/)
_playground/            ← dev-only UI experiments, never imported by the live app
  branding/             ← logo and typographic effect experiments
.claude/skills/         ← concert-screenshots, va-masters (tracked); the rest are local only
.claude/commands/       ← /shots and /picks (screenshot runs)
```

---

## Playground

`_playground/` holds UI experiments, one topic per subfolder, routed by `import.meta.glob` +
`React.lazy` in `PlaygroundRouter.tsx`. Tracked in git (backed up), **never shipped**: `main.tsx`
loads the router with a dynamic `import()` inside `if (import.meta.env.DEV)`, which a production
build replaces with `false`, so Rollup drops it and the glob. Run with `npm run dev` at
`/playground`. Keep that import dynamic and inside the `if` — a top-level import bundles every
experiment into `dist/`.

Rules:
- Each subfolder has exactly one MD file named for its topic (`branding/logo.md`), no version
  number, covering **all** TSX variants in the folder.
- TSX files are `v{N}-{slug}.tsx` (e.g. `v3-halation-per-letter.tsx`).
- The MD file has: `# {Topic} Playground — Reference & Progress Notes`, `## Goal` (one paragraph),
  `## Versions` (table: file → what it tried or changed), `## Key Decisions / Techniques`
  (rejected approaches, why, constraints), and `## Live Site Integration` only if extracted (file
  path, props, usage). Add sections as complexity warrants; `branding/logo.md` sets the depth.

---

## Deployment

- **Every push to `main` deploys the live site** — so nothing is pushed until Karl says.
- GitHub Actions (`.github/workflows/deploy.yml`) runs `python3 scripts/health-check.py` and
  `npm run check`, then `npm run build`, and publishes `dist/` to GitHub Pages. A failing check
  stops the deploy; the live site keeps the previous version. A newer push cancels a deploy still
  running.
- Vite copies `public/` into `dist/`; the plugins add `thumbs/`, `shows-lite.json`,
  `show-notes.json`, a page per show (`show/<ShowID>/index.html`, the link Copy link hands out, so
  a pasted link previews that show) and `404.html`. `dist/` is gitignored and CI-owned — **never
  commit it**.

---

## The data model

### What the site loads (derived at build time)
`public/shows.json` is the source of truth; the site does not load it. Every build (and `npm run
dev`) derives three files from it (`scripts/site-data.mjs`, wired in by
`scripts/vite-plugin-site-data.mjs`):

- `shows-lite.json` — every record minus `Notes` and the pipeline-only fields in `DROPPED`
  (`LastScannedAt`, `SourceEquipment`, `TotalSizeBytes`, …). Loaded first, about a quarter of
  the full file.
- `show-notes.json` — `{ ShowID: Notes }`, loaded straight after.
- `shows.json` — the full records minus the `PRIVATE` fields (`PrivateNotes`, and the drive's
  folder and file names, which can carry a taper's handle), written over the copy Vite publishes. The site's fallback; never carries a private field.

Nothing to do when editing `shows.json`. Two rules for code: **read Notes only through
`getNotes`** from `useShows` (show objects on the site carry no `Notes`), and **before displaying a
field, check it is not in `DROPPED`**, or it will be blank on the live site. `npm run check:perf`
fails on either, and on any published file carrying a `PRIVATE` field or site code reading one. If
the derived files are missing, the site falls back to `shows.json`.

### shows.json
Flat JSON array of show objects. Key fields:

| Field | Type | Notes |
|---|---|---|
| `ShowID` | 12-char hex string | Unique identifier |
| `Artist` | string | Must match exactly (used for grouping). No leading "The" — see Metadata conventions → Artist |
| `ShowDate` | `YYYY-MM-DD` or `""` | Empty = undated; sorts last. Rules: Metadata conventions → ShowDate |
| `EventOrFestival` | string | Festival/event name e.g. "Glastonbury Festival", "MTV Unplugged" |
| `VenueName` | string | Physical venue name — not the festival name |
| `City` | string | |
| `Country` | string | |
| `RecordingType` | string | "Proshot", "Soundboard", "Audience": how it was **filmed**. Never "Documentary"; the health check rejects it |
| `ContentType` | `"Documentary"` or absent | What the record **is**. Absent = a live show. Drives the card badge and the drawer pill (the Live / Documentaries filter was removed, 2026-10-13). See *Documentaries* below |
| `ChecksumSHA1` | 40-char hex string | SHA1 of the source file; used as image key |
| `Notes` | string | **Public.** Only text pasted verbatim from the show's own sidecar files, each under `---- filename ----`, minus tapers' names, contacts and links. Shown in the drawer. See *Notes and PrivateNotes* and *Tapers are never named* |
| `PrivateNotes` | string or absent | **Never on the site.** Everything Claude or Karl writes: provenance, corrections and their evidence, capture and identity notes. See *Notes and PrivateNotes* |
| `Hidden` | `"Yes"` or absent | Keeps the record in `shows.json` but off the site (filtered in `src/hooks/useShows.ts`). For two records of one recording where only one should show: set `DuplicateOf` to the shown record and say why in `PrivateNotes`. `DuplicateOf` alone does **not** hide (Jay-Z and Jack White carry it and are meant to show) |
| `ParentShowID` | ShowID or absent | Set on a record cut from a multi-artist **master** recording (festival broadcast, talk-show compilation). The drawer links to the master ("Part of …"); the master's drawer lists its records under "On this recording". One level only; the master must not be hidden. Checked by the health check |
| `SegmentStart` / `SegmentEnd` | `H:MM:SS` | Where that linked record sits on the master's timeline. Always set together with `ParentShowID` |
| `Lineage` / `Generation` | string or absent | **Public.** The transfer chain (`TV > VHS(1) > DVDR`, two chains joined with ` \| `) and the copy's generation (`Master`, `1st Gen`, `2nd Gen`), from the show's own sidecar, never naming a taper (*Tapers are never named*). Chains the first scan missed were added on review, 2026-10-18/19 (the review tools were removed 2026-11-15; git history has them). A new record takes both from its own sidecar when it is written |
| `DatePrecision` | `"month"`, `"day"`, `"year"` or absent | How much of `ShowDate` is known where its convention can't tell — see *ShowDate* below |
| `Broadcaster` | string or absent | The channel a pro-shot recording came from, as traders name it ("BBC Three", "WDR", "NBC"). Drafted from the record's own sidecar, folder name, programme or private notes and confirmed by the owner, or typed by the owner from the channel's logo on the stills (`tools/broadcaster`, 2026-10-18). A record he left blank says so in `PrivateNotes`, and the review never asks again. Shown with the source ("Pro-shot · BBC Three") |
| `FrameRate`, `ScanType`, `VideoKbps`, `AudioKbps`, `AudioTracks`, `DiscType`, `Menu`, `Chapters`, `ShowSizeHuman` | strings or absent | Read from the record's own files by the drive scan (`tools/drive-scan`, 2026-10-18; added, never overwriting). Bitrates are averages from size and length; `Chapters` only where the record is its titleset's whole programme; `ShowSizeHuman` only where the files are its own, in `TotalSizeHuman`'s units (binary, "GB"). Re-run: `scan.py` → `page.py` (review) → `apply.py` |
| `AddedOn` | `YYYY-MM-DD` or absent | When the recording joined the site; drives the New badge and the "Recently added" sort. **Set on every new record** — see *AddedOn* below |
| `Title` | string or absent | The name of a record that is not one show — a compilation or a film — as it is titled ("Pro Concert TV Clips 1994–1996"; owner, 2026-11-03). Shown where the event goes (`eventName` in `src/lib/specs.ts`), searched as its event; an undated record with a `Title` shows "Compilation" instead of "Undated" (documentaries excepted). Never in `EventOrFestival`, which lists only events |
| `Parts` | string or absent | A compilation's parts, one line per show it draws on: `date | name | place | songs` ("1994-02-08 | Sony Music TV Special · Club Citta | Kawasaki, Japan | Spoonman; Fell on Black Days"; owner, 2026-11-03). The date reads "Compilation 1994–1996" (the years the parts span), the drawer groups the setlist under each part, search finds the parts' names and places. Its songs, in order, must be the `Setlist` exactly, and a part's date is a full `YYYY-MM-DD` or blank (a month or year goes in its name) — `npm run check` (check-facets) fails otherwise |
| `NFT` | `"Yes"` or absent | Not for trade: a copy the owner agreed not to pass on (2026-11-02: ten traded from one taper, on his channel or labelled NFT by him). The card, list and drawer show a quiet **NFT** badge ("Not for trade" on hover). Say why in `PrivateNotes`, and name no one — the taper is `[taper]` |

### Notes and PrivateNotes
**The owner's rule (2026-10-07): `Notes` is public and holds only sidecar text; everything else
goes in `PrivateNotes`, which never reaches the site.**
- `Notes` — the text of an info file from the show's **own folder** (`info.txt`, `*.nfo`, `*.txt`),
  pasted verbatim under `---- filename ----`. Nothing else: no headings, summaries or comments of
  ours, and no file from outside the show's folder (a PC backup on the drive holds personal files).
- `PrivateNotes` — every word Claude or Karl writes: why a field changed and the evidence, splits
  and links, capture and aspect notes, identity checks, dated headings like `CONTENT TYPE (date)`.
  When in doubt, it goes here. Add new entries at the end, each starting with what and when.
- Visible to Karl in the Show Editor; `npm run check:perf` fails if it is ever published. It is
  still in the public repository, so it names no taper either (below).

### Tapers are never named
**The owner's rule (2026-10-16): no taper's or uploader's name, handle, email address or website,
and no tracker or trading-site name, anywhere in `shows.json`.** Traders must not go round Karl to
the taper, nobody's contact details go out without their permission, and the repository is public.
Lineage and Generation are published; the people in them are not.
- After pasting a sidecar into `Notes` (or any re-scan), run the redaction. It first captures every
  name, contact and link into `private/` (gitignored: `taper-contacts.md`, Karl's master record;
  `taper-originals.json`, the original text), then removes them from Lineage, Notes and
  SourceEquipment, marks them `[taper]` / `[tracker]` in PrivateNotes, and drops credit lines from
  Setlist:

  ```bash
  node tools/taper-redaction/apply.mjs            # dry run
  node tools/taper-redaction/apply.mjs --apply
  ```
- The health check blocks a push while any remain (`scripts/check-taper.mjs`: the rules, plus
  hashes of known handles in `scripts/taper-names.sha1.json`, so the repo never states them).
- Never write a taper's name, email or link into any field, PrivateNotes included, nor into a
  tracked file, a code comment or a commit message. Write `[taper]`. **The check reads only
  `shows.json`**: nothing checks a code comment or a commit message, so read your own for names
  before committing (review of 2026-12-11).
- **`private/` is closed to the dev server too** (`server.fs.deny` in `vite.config.ts`,
  2026-12-11): `npm run dev` serves any file under the project root, and answered a request for
  `private/taper-contacts.md` until then. Keep the entry; never serve the project root another way.
- Exempt: `FolderName`, `FolderPath`, `RepVideoFiles` — the tools find folders on the drive by
  them — and never published on the site (`PRIVATE` in `scripts/site-data.mjs`).
- **The rules miss credits written in unusual ways** ("DVD-R by …", "Reauthored by …", "thanks
  much to …"; 11 more names came out on 2026-10-19). Add the name to `private/taper-names.json` and
  re-run `apply.mjs --apply`: it is then removed in every show and its hash joins the check. A name
  under 3 characters can't go on that list (its hash would match ordinary words, "SD"): remove it
  by hand, saving the original text to `private/taper-originals.json` first.
- **The check reads each step of a lineage chain**: a step with no word it knows (`TECH` in
  `tools/taper-redaction/redact.mjs`) reads as a person. New lineage can trip it on a tool or a
  channel ("CapDVHS", "NBCHD"): make sure the word names no one, then add it to `TECH`. The
  redaction does the same and **cuts** the step (`VID(M) > DVDR(x)` lost `VID(M)`, 2026-11-06):
  read its diff after every `--apply`, restore the step, drop the false entry from
  `private/taper-originals.json`, and add the word to `TECH`.

### AddedOn — what's new
**The owner's rule (2026-10-16): "Recently added" starts from that day.** The 1,214 records then
are the collection at launch, listed in `scripts/collection-at-launch.json`, and carry no
`AddedOn`; git history can't date them (most records first seen in October 2026 were splits and
re-filings). Every record created since gets `AddedOn` = the day it was added, the screenshot and
VA-master procedures included. A record carved from one already on the site — a split, a re-key, a
linked record cut from an existing master — is not new: add its ShowID to the launch list instead.
The health check blocks a record with neither. `AddedOn` is the owner's New Zealand date, up to 13 hours
ahead of UTC; the site counts one day early as today (2026-11-07). The site works out the rest (`src/lib/added.ts`):
a card badge **New** for 90 days (a new show or a new copy alike: no room on the card; `BADGE_DAYS`, owner 2026-11-07), the
same shows under More filters → Added → New, and in the
drawer "Added … · new copy" when the show was already held, from its other copies. **Never a label
that ranks one copy above another** ("Better copy" was removed, owner 2026-10-29).

### Documentaries — `ContentType`
**The owner's rule: a record is a Documentary when half or more of its runtime is people talking
or narration over footage.** Standalone interviews, making-of, behind-the-scenes, MTV Cribs-style
shows, rockumentaries and TV biographies count. Storytellers, Unplugged and concert films with
backstage inserts do not. Judge from the footage, never the title or the notes. Each changed record
says why in `PrivateNotes` under `CONTENT TYPE (date)`.

Set `ContentType` whenever a record is created, the VA-master and screenshot procedures included.
For a borderline programme, use the read-only sweep tool (it samples by byte position, so broken
DVD timestamps cannot misplace a frame), then count talking/interview/archive/behind-the-scenes
frames against performance frames. 48 frames give about ±7%, so put anything between roughly 42%
and 58% to the owner.

```bash
python3 ~/VaultShots/doc_sweep.py <ShowID> [<ShowID> ...]   # contact sheets in ~/VaultShots/doc_sweeps/
```

Four pieces of documentary footage have no record **by the owner's choice** (2026-10-04). Do not
propose them again: the Cornell WDR interview (VTS_01 of the Audioslave `rar/` disc), the
interviews in VTS_03 of `Kings of Leon - BDO 2006 and 2004`, and the making-of (VTS_03) and EPK
(VTS_04) in `Supergrass - Pinkpop Festival Dutch TV 1997`.

### image-manifest.json
Maps `ChecksumSHA1 → [1, 2, 3, 4]` (available slot indices). Only listed slots are served.

---

## Image conventions

- Images are `{ChecksumSHA1}_01.jpg` … `_04.jpg`, JPEG only, up to 4 per show; slot 1 is the
  primary (shown on cards).
- **All slots within a show share identical pixel dimensions.**
- When adding or replacing: copy to `public/images/` with the right name, update
  `public/image-manifest.json` to the new set of indices, and **never** leave files in
  `public/images/temp-images/`.
- **Artist portraits** — the round picture on an artist's tile in search results — are the owner's
  picks in `src/lib/portraits.ts`: a ShowID and a slot per artist (109 artists, 2026-10-13), else
  the newest show's slot 1. Replacing that slot's image changes the tile; a merge, delete, hide or
  re-key of the record drops it to the fallback (the health check warns). Re-pick on the page
  `python3 tools/artist-portraits/build.py` renders; it starts from the picks in the code.

### Card thumbnails — build output, never committed
Cards load a 640px-wide WebP of slot 1, and of slot 2 for the hover crossfade
(`dist/thumbs/{checksum}_01.webp`, `_02.webp`, made by
`scripts/thumbs.mjs` at WebP quality 90 with sharp-YUV chroma); originals serve the drawer header
and the image viewer. Thumbnails regenerate from `public/images/` by content hash on every build
or `npm run dev`, so **there is nothing to do when images change**. They live in
`node_modules/.cache/vault-thumbs/` (and the deploy's Actions cache) — never commit them or put
them in `public/`. A missing thumbnail is not an error: the card falls back to the original.
`getImageUrl(checksum, 1 or 2, 'thumb')` gives the URL; only slots 1 and 2 have one.

### Image geometry — display shape, not stored shape
DVD and broadcast pixels are not square: an image written at the source's raw `Width`×`Height` is
**squashed** (720×576 PAL displays as 4:3 or 16:9, never 1.25). **Reach the display shape by
growing the under-sampled axis. Never downscale, and never upscale past native to make two shows
match.** Sizes legitimately differ by broadcast standard; the aspect ratio must be exact.

| Source | Standard | Display | Correct output |
|---|---|---|---|
| 720×576 | PAL | 4:3 | 768×576 |
| 720×576 | PAL | 16:9 | 1024×576 |
| 720×480 | NTSC | 4:3 | 720×540 |
| 720×480 | NTSC | 16:9 | 854×480 |
| 704×480 | NTSC | 4:3 | 704×528 |
| 1440×1080 anamorphic (SAR 4:3) | — | 16:9 | 1920×1080 |
| 1440×1080 square pixels (SAR 1:1; an AI upscale of a 4:3 DVD) | — | 4:3 | unchanged |
| 1280×720 / 1920×1080 | — | 16:9 | unchanged |

Read-only audits:

```bash
python3 scripts/audit-image-geometry.py                     # images vs record
python3 scripts/audit-image-geometry.py --artist "Nirvana"  # detail for one artist
python3 scripts/audit-aspect-vs-source.py --artist "Nirvana"   # record vs SOURCE
```

The first compares the **images** to the **record**: squashed stills, and images that belong to no
record (`no show record`; run it after merging, deleting or re-keying any record). The second compares the
**record** to the **source on the drive**, which catches a wrong record the first cannot (the
images agree with it). Run them for the current list; never copy one in here.

- **A record's `AspectRatio` is often wrong** (discs declare 4:3 for a squeezed 16:9 broadcast).
  Where a capture finds a wrong aspect, correct the record in the same session, evidence in
  `PrivateNotes`.
- **Letterbox bars are kept, always** (owner, 2026-10-05). Capture the whole stored frame;
  `AspectRatio` is the **frame** ratio; measured letterbox rows go in `PrivateNotes`. Correcting a wrong
  aspect flag is still right — it crops nothing. The form `4:3 (letterboxed 16:9)` survives only on
  legacy records whose images were cropped (the audit reports them as `letterboxed - needs
  cropdetect`); never write it for a new capture.
- **Look at a record's CURRENT stills before trusting its identity.** The geometry audit passes a
  record keyed to the wrong titleset, or showing another band, if the shape is right.
- Two Smashing Pumpkins records (`d9b007dd78f2`, `32fafc677477`) can never be corrected: their
  nested folder no longer exists on the drive.

Capture and replacement belong to the `concert-screenshots` skill
(`.claude/skills/concert-screenshots/SKILL.md`): the procedure, the fixed encode settings
(lanczos, `-q:v 2`, `yuvj420p`, `setsar=1`, no sharpening or colour changes) and the read-only
safety rules. Never hand-roll ffmpeg for this. Read its "Field lessons — collection traps" before
any capture or record-splitting work.

### Temp images workflow
Karl drops stills into `public/images/temp-images/`, named `vlcsnap-YYYY-MM-DD-HHhMMmSSsNNN.jpg`,
and names the hero by the last three digits (`'839' hero` = the file ending `s839.jpg` → `_01`).
The rest follow in ascending timestamp (filename) order unless he says otherwise. Use the tool:

```bash
python3 tools/add-temp-images.py --show "irving plaza" --hero s257           # dry run: prints the plan
python3 tools/add-temp-images.py --show "irving plaza" --hero s257 --apply   # writes it
```

`--show` is a substring of Artist + FolderName (`--artist` narrows it). It refuses an ambiguous or
empty match, an image more than 2% off the record's `AspectRatio`, and a repo with missing or
orphaned images. `--apply` backs up replaced slots to `~/VaultShots/promote-backup/`, writes the
slots, deletes surplus ones, rewrites the manifest as `[1..N]`, checks nothing else changed, and
empties `temp-images/`. Where two copies of a show exist, narrow `--show` (Karl names the copy by
`TotalSizeHuman`).

By hand: find the record and its `ChecksumSHA1`; `ls public/images/{checksum}*`; copy the stills to
`{checksum}_0{n}.jpg` in order; set the manifest to exactly the new slots; **delete old slot files
no longer in the manifest** (replacing 4 with 3 always leaves one); delete the temp images.

---

## Temp checksum stubs
A record created before its files were scanned gets a random 40-char placeholder checksum, marked
by `"TEMP CHECKSUM - update when files are scanned"` in `PrivateNotes`. **A downloaded file not on the
drive yet is never a stub**: its checksum is the SHA1 of the file itself, which moving it to Live
Music doesn't change, and its `FolderPath` is where it is expected (the drive root) — the
`concert-screenshots` skill §13b (2026-10-29). None remain; list any with:

```bash
python3 -c "
import json
for s in sorted(json.load(open('public/shows.json')), key=lambda x: (x['Artist'], x.get('ShowDate') or 'zzzz')):
    if 'TEMP CHECKSUM' in (s.get('Notes') or '') + (s.get('PrivateNotes') or ''):
        print(s['ShowID'], s['Artist'], s.get('ShowDate') or '(undated)')
"
```

**Match a stub by CONTENT, never by name**: hash the representative media and compare against
every existing `ChecksumSHA1` before writing anything (folders are often filed under unrelated
names, e.g. `Bon Jovi - Nokia Theatre` as `STREAM`). With the real SHA1: update `ChecksumSHA1`,
rename the image files, update the manifest key, clear the Note.

---

## Git workflow

- **Work is committed straight to `main`. Never push until Karl says** — every push deploys.
- **Commit by explicit path, in one command**, and never leave anything staged — parallel sessions
  share one git index: `git commit -m "…" -- path/one path/two`. A new file is added in the same
  command: `git add path/new && git commit -m "…" -- path/new path/other`.
- **Add by explicit path, never by directory, never with `-f`** (the old `git add -f public/`
  habit re-committed `public/.DS_Store`).
- Git ignores `dist/`, `public/images/temp-images/`, `tools/show-editor/index.html`, `private/`,
  `.claude/settings.local.json`, and every `.claude/skills/` folder except `concert-screenshots/`
  and `va-masters/` (the design skills are local). `_playground/` is tracked but never shipped.
  Since 2026-12-11 it also ignores what has no place in a public repo, so a slip is refused:
  `*.csv`, `*.sqlite`, `*.db` (scan outputs), `.env.*`, and keys (`*.pem`, `*.key`, `*.p12`).
- **Tailwind v4 reads class names from every file git does not ignore.** A tracked folder that is
  not the site must be excluded in `styles/globals.css` with `@source not` (as `public/`,
  `_playground/`, `.claude/`, `docs/`, `scripts/`, `tools/` and the two
  Markdown files at the root are), or its words become production CSS.
- GitHub occasionally returns `HTTP 408` on push; the commit is fine — retry `git push origin main`.

### Health check
`scripts/health-check.py` runs from the local pre-push hook and in the deploy. Run it anytime:
`python3 scripts/health-check.py`.
- **Blocks:** a `ShowDate` that is not a real `YYYY-MM-DD` or blank; a record without `ShowID` or
  `Artist`; duplicate ShowIDs; a `ParentShowID` that is not a record, is a hidden master of a shown
  record, is itself linked, or lacks `SegmentStart` < `SegmentEnd` (`H:MM:SS`); a `ContentType`
  other than `Documentary`, or "Documentary" in `RecordingType`; one artist under two names, or a
  name starting with "The"; a manifest slot whose file is missing; a new record with no `AddedOn`
  (and not on the launch list), or an `AddedOn` that isn't a real date since 2026-10-16; a
  `DatePrecision` that disagrees with its `ShowDate`;
  **setlist loss**; a taper's
  name, contact, link or tracker name in `shows.json` (*Tapers are never named*).
- **Setlist loss** — a song gone from a `Setlist`. Songs that moved to a record which gained them
  (a split) pass; a deliberate removal needs an entry in `scripts/setlist-removals-approved.json`
  with the exact strings and the reason (or `sha1:<hash>` of a string that names a taper). It compares the working tree with `HEAD`, so it sees only
  **uncommitted** changes: run it before committing a `shows.json` edit.
- **Warns only:** checksums missing from the manifest, orphaned images, temp checksums, files left
  in `temp-images/`, records with no checksum, deprecated or garbage `EventOrFestival` values, a
  "N shows" figure in README or CLAUDE.md more than 2% off the data, uncommitted README/CLAUDE.md
  edits, an artist portrait pick that no longer resolves.

### Commit message style
Conventional commits: `feat(shows):` new record or image · `fix(shows):` metadata correction ·
`feat(images):` image replacement/addition · `chore:` sync, cleanup · `feat(ui):` / `fix(ui):`
frontend. Always end with (unversioned on purpose, so it never goes stale):
```
Co-Authored-By: Claude <noreply@anthropic.com>
```

---

## Metadata conventions

These rules apply every time any field in `shows.json` is created or edited. No exceptions.

### Artist
One artist, one exact string — the artist view and A–Z directory group on it, so two spellings
split a band's records (owner, 2026-10-04).
- **No leading "The"** — `Strokes`, `Killers`, `Prodigy`, `Fray`, `Who`. Search still finds
  "The Strokes" (`normaliseArtist` drops the article).
- **The band's own spelling** — `Fun Lovin' Criminals`, not the folder's `Fun Loving`.
- **"Person & the Band" is filed under the person** — `Iggy Pop`, `Neil Young`, `Tom Petty`,
  `Bob Marley`, `Juliette Lewis`; say the billing in `PrivateNotes`. Not a band whose name merely
  contains "the": `Echo & the Bunnymen`.
- **Small words lower-case** — `Kings of Leon`, `Alice in Chains`, `Queens of the Stone Age`.
- **Solo careers are separate artists** — Chris Cornell is not Soundgarden.

**Before creating any record or starting any per-artist run, look up the stored spelling** and
reuse it exactly; most tools match `Artist` exactly and fail silently on a variant. The health
check catches case, "The", punctuation, `&`/`and` and accent variants, but not spelling ones
(`Lovin'` / `Loving`):

```bash
python3 -c "
import json; a='prodigy'
print({s['Artist'] for s in json.load(open('public/shows.json')) if a in (s.get('Artist') or '').lower()})"
```

### Split bills — one record per band, per tape
A tape with two bands' sets gets **one record per band**, time-windowed to that band's set, each
with its own setlist (owner, 2026-09-30); a joined name like `Incubus / Deftones` is invisible to
an exact-match filter on either band. File it with the `va-masters` procedure (a Various Artists
master plus linked records). Split only where the sets are separable in time, and confirm with the
owner first. Before calling an artist finished, check for a joined name:

```bash
python3 -c "
import json
a='Incubus'
for s in json.load(open('public/shows.json')):
    art=s.get('Artist') or ''
    if a.lower() in art.lower() and art != a: print(s['ShowID'], repr(art))
"
```

### Duplicate recordings
Every recording of the same show shares an identical `ShowDate`, `EventOrFestival`, `VenueName`,
`City` and `Country`. The most complete record is the reference; update the others to match, and
scan for duplicates whenever you edit any of these fields.

### ShowDate
- `YYYY-MM-DD` or `""` — nothing else, ever (no `"0000-00-00"`, `"Compilation"` or placeholders).
- Only the year known → `YYYY-01-01`; year and month → `YYYY-MM-01` **and `"DatePrecision":
  "month"`**, or the site shows the 1st as the real day. A real date on the 1st that could pass
  for a placeholder (a New Year's Day show) → `"DatePrecision": "day"`. Without the field,
  `YYYY-01-01` means the year alone and any other date the day (`datePrecision` in
  `src/lib/specs.ts`; the site shows "2001", "May 2001 (day unknown)"). The health check blocks a
  `DatePrecision` that disagrees with its date. The collection's 1sts of the month were reviewed
  on 2026-10-17 (F7).
- Compilations, documentaries, rockumentaries and TV-only specials with no air/performance date → `""`.
  A compilation's name goes in `Title`; the site then says "Compilation", not "Undated".

### Text encoding
No U+FFFD (mojibake) in any field. Read a latin-1 or cp1252 sidecar in its true encoding before
pasting from it — the Artifact publisher refuses any page containing U+FFFD.

### Country
Always the full English name, consistently across duplicate recordings: `United States` (not
`USA`/`US`), `United Kingdom` (not `UK`), `Netherlands` (not `The Netherlands`), `South Korea`.

### VenueName
- The name the venue had **at the time of the show**: "Brixton Academy" before 2011 (then O2
  Academy Brixton), "Wembley Stadium" not "EE Wembley Stadium", "The Shoreline Amphitheatre" not
  "Shoreline Amphitheater at Mountain View" for older shows.
- The physical venue only (the festival goes in `EventOrFestival`); strip date prefixes
  (`"2001-08-16 - Festival Name"` → `"Festival Name"`).

### Known festival metadata (canonical — do not introduce variants)

| Festival / Show | EventOrFestival | VenueName | City | Country | Notes |
|---|---|---|---|---|---|
| Pinkpop | `Pinkpop` | `Megaland` | `Landgraaf` | `Netherlands` | |
| Roskilde Festival | `Roskilde Festival` | `Dyrskuepladsen` | `Roskilde` | `Denmark` | |
| Rock im Park | `Rock im Park` | `Frankenstadion` | `Nuremberg` | `Germany` | Not `Nürnberg` |
| Eurockéennes (Belfort) | `Eurockéennes Festival` | `Presqu'île de Malsaucy` | `Belfort` | `France` | Not `Les Eurockéennes` |
| Lowlands | `Lowlands Festival` | `Evenemententerrein Walibi Holland` | `Biddinghuizen` | `Netherlands` | Not just `Lowlands` |
| SWU (Brazil) | `SWU Music & Arts Festival` | _(blank)_ | `Itu - Sao Paulo` | `Brazil` | Not `SWU Festival` |
| Letterman | `David Letterman` | `Ed Sullivan Theater` | `New York` | `United States` | |
| Jools Holland | `Jools Holland` | `BBC Television Centre` | `London` | `United Kingdom` | |
| Tonight Show (Fallon) | `Jimmy Fallon` | `30 Rockefeller Plaza` | `New York` | `United States` | Shows from 2014 onward |
| Tonight Show (Leno) | `Jay Leno` | `NBC Studios` | `Burbank` | `United States` | Shows before 2014 |
| Conan (all eras) | `Conan O'Brien` | _(blank)_ | _(varies)_ | `United States` | Covers both NBC Late Night and TBS Conan eras |
| Jimmy Kimmel | `Jimmy Kimmel` | `El Capitan Theatre` | `Los Angeles` | `United States` | |
| Carson Daly | `Carson Daly` | _(blank)_ | `New York` | `United States` | |
| Saturday Night Live | `Saturday Night Live` | `30 Rockefeller Plaza` | `New York` | `United States` | |
| KROQ Almost Acoustic Christmas | `KROQ Almost Acoustic Christmas` | _(blank)_ | `Los Angeles` | `United States` | Annual KROQ radio event |
| MuchMusic (intimate) | `Much Music Intimate & Interactive` | `Chum City Building` | `Toronto` | `Canada` | `&` not `and` |
| Nissan Live Sets | `Nissan Live Sets on Yahoo! Music` | _(blank)_ | _(varies)_ | `United States` | Full name always |
| Farm Club | `Farm Club` | _(blank)_ | `Los Angeles` | `United States` | USA Network late-night music show (2000–2001) |
| Reading Festival | `Reading Festival` | `Little John's Farm` | `Reading` | `United Kingdom` | The site since 1971 |
| Leeds Festival | `Leeds Festival` | `Bramham Park` | `Leeds` | `United Kingdom` | 2003 onward |
| Reading + Leeds, site unknown | `Reading and Leeds Festival` | _(blank)_ | _(blank)_ | `United Kingdom` | Only when the footage names neither site — check stage banners ("Carling Weekend Reading") first. The Event filter shows all three Reading/Leeds names as one option, "Reading & Leeds" (`EVENT_GROUPS`, `src/lib/url.ts`) |

### EventOrFestival
The festival or event name only — never dates, venue or city. Host-led talk shows use the host's
name (table above). Leave blank for a standard headline show with no named event.
- An edition with its own name keeps it: `Rock in Rio Lisboa`, `Rock in Rio Madrid`,
  `Lollapalooza Brasil`. One name per series, no year: `Woodstock`, `MTV Spring Break`, `MTV $2 Bill`.
- Never a release, compilation or film title (`Live in Japan`, `TV Compilation 2`, `Thank You DVD`) —
  leave it blank; that name goes in `Title`. The site labels this field **Event** (owner, 2026-10-13).

### Setlist format
**Always** one semicolon-separated string — never newlines, numbers or bullets:

```
Song One; Song Two; Song Three; Encore break; Song Four; Song Five
```

- Songs separated by `; ` (semicolon + space); the encore separator is exactly `Encore break`.
- Covers inline: `In the Flesh (Pink Floyd cover)`; acoustic versions inline: `Just Because (Acoustic)`.
- A partial setlist ends with ` (incomplete)`.

### Setlist sourcing
- **The recording outranks everything.** What is captioned, printed or visible on screen is
  primary evidence about *this* recording. Where a published setlist disagrees, the video wins:
  write it, mark a partial list `(incomplete)`, record the conflict in `PrivateNotes`. Dates
  likewise: use external sources to choose between candidates the recording narrows down, then
  **commit to the best-evidenced one** and say why in `PrivateNotes`.
- **A sidecar inside the show's own folder is truth on its own** (`*.nfo`, `*.txt`, `info.txt`,
  `*.md5`) — written from the disc by whoever made it. Check it first; write the setlist, paste the
  file verbatim into `Notes` under `---- filename ----`, and say in `PrivateNotes` that the setlist
  came from it. House formatting still applies.
- Otherwise **2+ independent sources must agree** on songs and order, ranked: setlist.fm (check
  the user-confirmed count) · official band tour pages · published reviews (Rolling Stone, NME,
  Billboard, Pitchfork, local press) · YouTube full-show videos with confirmed date/venue · fan
  forums or Dime A Dozen NFOs with eyewitness accounts. With one source, or a conflict, leave it
  blank and note the conflict. Never reconstruct a setlist from tour averages or nearby shows.
- **Another recording of the same show** lends its setlist once the owner confirms they are one
  show (2026-10-14): copy it, align the five identity fields (Duplicate recordings), and note
  `SETLIST (date): copied from <ShowID>`. Not when the copy is a much shorter cut — it cannot hold
  every song; note `Setlist NOT copied` and ask which. A "different shows" answer is noted as
  `not the same show as <ShowID>`; the review page reads these notes and never asks twice.

```bash
python3 scripts/audit-sidecar-setlists.py --artist "Bush"   # read-only: sidecar songs missing from records
python3 tools/missing-setlists/build.py                     # every missing setlist + twins with one → review page
```

### Setlists that are populated but wrong
A non-empty `Setlist` is not a checked one. Sidecars pasted in wholesale leave header lines at the
top (band, venue, date, city) and trailer notes at the bottom (running time, lineage, credits,
"thanx to") — check the **first and last three entries** of any long setlist. A disc-numbered
segment (`Interview (cuts in)`, `jam`) belongs in `PrivateNotes` rather than being deleted silently, and
real songs collide with junk patterns (*Taper Jean Girl*, *Running on Faith*, *Pumping On Your
Stereo*). **On hold (owner, 2026-10-17):** interview, intro, jam and interlude entries stay in the
setlist for now — don't move them, or propose it, unasked. The site shows `Encore break` as a
divider, not a song.

---

## The original drive scans

The collection was first catalogued in Oct–Nov 2025 by scripts that scanned the original hard
drives and merged their CSVs into the first `shows.json`. The scripts were removed on 2026-11-15
and are in git history (`data-pipeline/`). Their CSVs hold every sidecar's raw text, tapers'
contacts included: they are kept in `private/data-pipeline-scans/`, untracked since 2026-10-16,
and git ignores every `*.csv` (2026-12-11).
Do not edit them, and **never copy their output over `public/shows.json`**, which has been
corrected by hand record by record since. New shows arrive through the Downloads intake (the
`concert-screenshots` skill, §13b), and `tools/drive-scan` reads each record's own files on Live
Music.

**A scanner reads every folder it is pointed at, music or not, and pastes text from any file it
finds — and the repo is public.** The Big Daddy scan walked a PC backup (`Karls PC before it dies/`)
and committed text from Karl's personal documents; on 2026-10-07 those 19 rows were purged from
every commit and force-pushed. Before committing any scan output, check its folder paths and Notes
for anything that is not a show, and run the taper redaction.

### Drives
`MasterDriveName` is the drive a record was **originally catalogued from** (mostly `Seagate
Expansion Drive` or `Big Daddy`) and never changes. **The whole collection now lives on one drive,
`Live Music`** (`/Volumes/Live Music`), which every capture and audit script reads. **`FolderPath`
is the record's folder (or loose file) on Live Music** (owner, 2026-11-01: 1,140 records re-pointed
from the drive scan's matches, each verified by its own `RepVideoFiles`; the old paths are in git
history and `private/folderpaths-2026-11-01.json`). The 21 whose files could not be verified keep
their old path; the tools still resolve folders by name and content hash, so those work as before.
Shows added from `~/Downloads` before the owner moves them carry the path they are expected at
(`/Volumes/Live Music/<file name>`); after the move, find each file by exact size and correct
`FolderPath`, `FolderName` and `RepVideoFiles` (a loose file's name is all three), by hand: never
change `MasterDriveName`, and keep split records' distinct `FolderName`s.

---

## Metadata enrichment workflow

A **recurring task**: each session picks an artist (or batch) and fills missing or placeholder
`ShowDate` (year- or month-only → full date), `Setlist`, `EventOrFestival` and `VenueName`.
Research is inline web search; no scripts or accounts needed.

Identify each show from, in order: `FolderPath` / `FolderName` (dates, venue shorthand, event
names), `Notes` and `PrivateNotes` (lineage, broadcast source, eyewitness text), `EventOrFestival`, `City` + `Country`
+ year, `VenueName`.

Research rules:
- **2+ independent sources must agree** before any field is written (ranking: Setlist sourcing;
  the recording and a sidecar in the show's own folder outrank them).
- **A search engine's summary is not a source — only a page you fetched and read is.** It can point
  at where to look; it never counts toward the two.
- With one source, or a conflict, leave the field unchanged and tell the owner.
- **One exception, not a precedent:** for the 2026-10-17 date-precision research the owner said
  one fetched source per date was enough. Every other field,
  and any new research, still needs two.

Workflow: scan the artist's records → research → present **all** proposed changes as one numbered
batch on a review page with an A (keep) / B (change) choice per row → write only what the owner
chooses → health check → commit (`fix(shows):` / `feat(shows):`). **Never write to `shows.json`
before the owner confirms.** Trigger phrases: "Check [Artist] for missing setlists", "Enrich
[Artist] shows", "Pick up metadata enrichment — do [Artist] next", "Continue enrichment".

### Karl's own edits — the Show Editor
`python3 tools/show-editor/build.py` renders `tools/show-editor/index.html` (gitignored; rebuild
after any `shows.json` change): one page, A–Z by artist, curatorial fields editable, technical ones
locked. It writes nothing — Karl pastes a text patch (`EDITS FOR N SHOWS … from: / to:`) into a
session. Apply it exactly as written, change nothing else (his edits need no second source), run
the health check and commit.

---

## Front-end performance

Measured, not guessed: these rules took the drawer from 400–600 ms to open to ~30 ms. `npm run
check:perf` (part of `npm run check`) enforces every rule not marked (unchecked):

- **No motion components inside `ShowCard`.** Its hover and focus layers are CSS (`group-hover`,
  `group-focus-visible`); ~1,200 cards × animated components re-render together. Use `motion` for
  one-off elements (drawer, hero), never per card. This rule beats the vendored animation skills.
- **`AnimatePresence` around views or grids sets `presenceAffectsLayout={false}`** — at its
  default it re-renders every motion component beneath it past `React.memo`. The biggest cost.
- **Props that reach cards are stable.** `ShowCard` and `ShowGrid` are memoised: pass
  `onSelect={onShowClick}`, never `onClick={() => …}`. `getImageUrl` (useShows) and
  `handleShowClick` (App) are `useCallback`s. One inline arrow re-renders every card.
- **`inert` behind the drawer waits for the animation** — on when the slide-in finishes, off when
  the slide-out finishes (`drawerSettled` in App, `onSettled` in ShowDrawer). Toggling it restyles
  the whole page; inside the click it delayed the first frame. The backdrop covers the page and
  focus is trapped meanwhile.
- **Scroll-linked drawer styles go to the DOM, never React state.** The docking header's scroll
  listener writes `--p` onto the drawer (`style.setProperty`) and the `drawer-dock-*` rules in
  `styles/globals.css` follow it; a state update per scroll frame would re-render the whole drawer.
  The same for the filter bar's phone fold (`data-folded`, `--fold` in `FilterBar`), which returns
  before any layout read on desktop.
- **No layout reads in the drawer's opening frame** (unchecked). The docking header measures itself
  two frames after the drawer opens; measuring in the click's frame added ~50 ms at 4× (116 → 166 ms).
- **Card images use native `loading="lazy"`** in `LazyImage` — no per-image IntersectionObserver,
  no `translateZ(0)` or `will-change` (each pins a compositor layer per card). Only a grid's first
  `PRIORITY_CARDS` (4) load eagerly, at high priority: the first screen (mobile audit R14).
- **Cards load the build thumbnail**, with the original as `fallbackSrc`; anything shown large uses
  the original (the drawer header fades it in over the thumbnail). The hover crossfade's second still
  (slot 2's WebP) mounts only on a card's first hover or focus, never with the grid, and loads first
  and alone at high priority; the drawer's prefetch of the originals waits until it lands (or 300ms),
  at low priority. Started together, they shared the line and the still took ~0.8 s to appear.
- **Hover stills are preloaded ahead of the hover** (`src/lib/hoverPreload.ts`, started once in App):
  mouse devices only, never with save-data; only the cards on screen (±¼ screen) once scrolling has
  rested 250ms, or once new cards stop arriving, nearest the pointer first, two at a time at low
  priority, each once. One listener for the page, reading positions at rest — no per-card observer.
  Costs ~36 KB per card someone stops on (the benchmark's full scroll: 36 → 38 MB); phones fetch none.
- **The first load is the trimmed show list**, not `shows.json`. Notes arrive afterwards in their
  own lookup, never merged into the show objects (that would re-render every memoised card).
- **Fonts are self-hosted** (`public/fonts/README.md`), DM Sans preloaded. Never add a Google
  Fonts `<link>` — it is render-blocking.
- **No `content-visibility` on cards** (unchecked) — rejected three ways: on the button it clips
  the hover zoom and shadow; on the image it delays lazy loading so cards scroll in blank; on the
  overlays it made fast scrolling choppier.
- **The wordmark's hover stays out of the first load** (unchecked). `ThermalLogo` imports
  `thermalEngine` with a dynamic `import()` when the browser is idle, and only with a mouse and
  without "reduce motion": 8 KB gzipped that a phone never fetches. Keep the import dynamic, and
  keep `THERMAL_DEFAULTS` out of `ThermalLogo.tsx` (a static import of the engine puts its shaders
  in the main bundle). Its canvas draws only while the cursor is on the logo or the heat is still
  cooling; building its pictures costs ~100–120 ms once, at idle (2026-12-11).
- **No preload of the show data, and the search index stays in the first render** (unchecked) —
  both tried on 2026-12-11 and rejected on the numbers (phone profile: 390 px, fast 4G, 4x CPU;
  medians of 3, twice over). `<link rel="preload" as="fetch">` for `shows-lite.json` and the
  manifest: the data shares the line with the JavaScript, so first paint went 0.70 → 0.92 s for
  cards under 0.1 s sooner. Building the MiniSearch index when idle rather than in the first render (it
  costs ~90 ms on a laptop, ~360 ms at 4x): cards 0.4 s sooner at 4x, but the largest image no
  sooner (the idle build seems to land while the first images paint), and nothing a laptop shows.

**Measure before and after** any change to cards, grids, the drawer or image loading:

```bash
npm run perf               # build, serve, check drawer behaviour, time it, apply budgets (~4 min)
npm run perf -- --quick    # one run per CPU speed (~2 min)
npm run perf -- --url https://karl0s.github.io/digital-vault/   # probe any server, e.g. live
```

Single runs swing widely, so compare medians, never one run against one. The script uses
Playwright's headless shell from `~/Library/Caches/ms-playwright/` (Chrome.app will not start
headless from a sandboxed shell). Still open: virtualising Browse, only if a real phone stutters
(it costs in-page Cmd+F).

**Page load, measured on the live site (2026-12-11, cold cache, the review that found nothing
worth changing).** Laptop, 1440 px, no throttle: first paint 0.35 s, the first cards' images in
by 0.6–0.7 s, largest paint 1.2–1.9 s (the stills fade in). Phone profile as above: first paint
0.85 s, largest paint 3.2 s on the landing and 4.4 s with all 1,277 cards. A first visit downloads
178 KB of JavaScript, 12 KB of CSS, 405 KB of data (the list 198, notes 173, manifest 34; all
gzipped) and 86 KB of fonts, then ~35 KB a card: 1.1 MB on a phone's landing, 1.5 MB on a
laptop's (a mouse adds the wordmark's hover, 8 KB, at idle). GitHub Pages caches everything for
ten minutes and no longer; that is not ours to set.
One shift is left, its cause not traced: on a link straight to results, the results block moves
up ~280 px once as the data arrives (layout shift 0.14 on a laptop, under 0.06 on a phone).

---

## Front-end architecture and UI patterns

**Read `docs/frontend.md` before changing anything in `components/`, `App.tsx`, `src/` or `styles/`.**
It holds the breakpoints (six tiers, one test size each, defined in `styles/globals.css`), the Browse
architecture (shell, views, filter state, canonical URL, results pipeline, controls, grids) and the
UI patterns (close buttons, the iOS keyboard rule, the masthead, and the show drawer's sizing per
breakpoint, docking header, modal behaviour, layout, screenshots and image viewer). Keep it current
when you change any of them.

### Checks
`npm run check` = `check:perf` (Front-end performance), `check:url` (canonical
serialisation), `check:facets` (counts against the real `shows.json`), `check:store` (stable
selector snapshots), `check:brush` (brush geometry), `check:search` (every artist view returns
exactly that artist's shows, hand-checked search cases, free-text grouping, literal matching and
Did you mean cases, and trader queries — dates, initials, other names, tech terms, field filters;
`scripts/search-precision.ts`), `check:pages` (a page per show for every visible record, nothing
private on them; `scripts/check-show-pages.ts`) and `typecheck`. Run it after any code change; the
deploy runs it too.

---

## Featured shows
**No "Recently added" row** above them (owner, 2026-10-29: Featured only for now; the way back is
commented in the file). `components/FeaturedRows.tsx` → `FEATURED_IDS`: 12 hand-picked ShowIDs (owner, 2026-10-15; the
grid's columns, 2 to 6 by width, are `GRID_TRACKS` in the same file), shuffled once per load, shown on Browse only while nothing filters. A missing ID
drops out silently. The comment beside each ID says why that copy was chosen — keep doing that.

---

## Key stats
Recompute rather than quote — numbers here go stale:

```bash
python3 -c "
import json, collections
d = json.load(open('public/shows.json'))
a = collections.Counter(s['Artist'] for s in d)
f = collections.Counter(s['EventOrFestival'] for s in d if s.get('EventOrFestival'))
print(len(d), 'shows /', len(a), 'artists /', sum(s.get('Hidden') == 'Yes' for s in d), 'hidden /',
      sum(bool(s.get('ParentShowID')) for s in d), 'linked /', sum(s.get('ContentType') == 'Documentary' for s in d), 'documentaries')
print(a.most_common(9)); print(f.most_common(7))
"
```
