# Logo Playground — Reference & Progress Notes

## Goal
Experiment with a new "THE VAULT" logo treatment inspired by a halation/chromatic blur effect
seen in a reference image (word: BLUR, dark background, purple/cyan radial glow).

---

## Typeface Decision
**Archivo** weight 700 (Google Fonts family, SIL OFL) — final choice for v4+.
- Heavy, wide, sharp square terminals — no rounding
- The reference image BLUR letterforms LOOK rounded only because the glow/blur softens them
- The underlying font is hard-edged; rounding is an artifact of the effect, not the typeface
- Rejected: Nunito Black (too rounded), VAG Rounded (too rounded), Archivo Black (too heavy at large sizes — switched to Archivo weight 700)
- The playground variants load it at runtime from Google Fonts
  (`https://fonts.googleapis.com/css2?family=Archivo:wght@700;800;900&display=swap`). That is
  dev-only and fine there; the live site self-hosts it instead — see Live Site Integration.

---

## Reference Image Analysis

### Effect Vocabulary

| Term | What it means here |
|---|---|
| **Halation** | Light bleeding beyond the letterform edge, as if overexposed film |
| **Chromatic aberration** | Colour channels diverging — purple and cyan split to different positions |
| **Irradiation** | White visually swelling beyond its true boundary (optical illusion + blur) |
| **Film bleed** | Emulsion-era term for colour spreading into adjacent areas |
| **Bloom** | The soft luminous spread of a bright light source |
| **Colour fringe** | The visible coloured edge produced by chromatic aberration |
| **Radial aberration** | Aberration that points away from the image centre — stronger at edges |
| **Screen composite** | Additive blend mode — layers add light, never darken |
| **One-sided smear** | Asymmetric blur that trails in one direction only (not symmetric Gaussian) |

### Per-Letter Radial Effect — Key Insight
The effect is NOT applied globally. It behaves like **radial lens chromatic aberration**:
- **Left-side letters**: colour fringe and smear push **downward** (below baseline)
- **Right-side letters**: colour fringe and smear push **upward** (above cap line)
- **Centre letters**: effect tapers — weakest glow, least offset
- This creates a diagonal arc of colour across the word, not a flat uniform glow
- Intensity scales with distance from centre — edges are strongest

### Layer Structure (v5)

| Layer | Colour | Technique | Blend | Role |
|---|---|---|---|---|
| 1 | Purple `#9333ea` | feGaussianBlur + feOffset per letter | Screen | Wide outer bloom, radial offset |
| 2 | Cyan `#06b6d4` | feGaussianBlur + feOffset per letter | Screen | Chromatic fringe, directional offset |
| 3 | White | feGaussianBlur + feOffset + feComponentTransfer | Screen | Irradiation — bleed beyond edge (opacity-controlled) |
| 4 | White | Vertical gaussian + radial feOffset | Screen | One-sided vertical smear per letter |
| 5 | White | Elliptical gaussian (H >> V) | Screen | Horizontal taper blur (strong at edges, zero at centre) |
| 6 | White | SourceGraphic | Screen | Sharp luminous core letterform |
| Global | — | CSS `filter: blur()` on SVG element | — | Uniform overall softening |

---

## Implementation — SVG Filter Approach

### Why SVG filters
- `feGaussianBlur` operates on text alpha directly — no box bleed
- `feBlend mode="screen"` composites layers additively (bright on dark)
- `feOffset` enables per-layer directional push
- `feFlood` + `feComposite in2="SourceAlpha" operator="in"` flood-fills only the letter shape
- Applied per `<text>` element — enables per-letter filter variation
- No external dependencies, vector, scales perfectly

### Character positioning
Use SVG DOM `getStartPositionOfChar(i)` on a hidden measurement `<text>` element after
`document.fonts.ready`. Returns exact per-character x positions accounting for font metrics
and letter-spacing. Each character is then rendered as its own filtered `<text>` element
at its measured x position with its own unique filter ID.

### Normalised position formula
```
visibleChars = chars excluding spaces
mid = (N - 1) / 2          // where N = count of visible chars
t = (visibleIndex - mid) / mid    // −1 to +1
absT = Math.abs(t)                // 0 at centre, 1 at edges
```

### Per-letter value formulas (v5)
```
cyanDy          = −t × maxCyanOffset           // directional fringe offset
purpleBlur      = minBlur + absT × (maxBlur − minBlur)
cyanBlur        = minBlur + absT × (maxBlur − minBlur)
irradiation     = 4 + absT × (irradiationMax − 4)
irradDx/Dy      = t × irradOffset, −t × irradOffset   // radial direction
smearBlur       = absT × maxLetterBlur         // vertical smear magnitude
smearDy         = −t × maxLetterBlur           // vertical smear direction
hBlur           = absT × maxHBlur              // horizontal taper blur magnitude
```

---

## One-Sided Vertical Smear (key technique)

**Problem with feGaussianBlur alone:** standard Gaussian blur spreads equally in all directions.
Shifting with feOffset just moves the blur — it doesn't make it one-sided.

**Solution:** vertical-only Gaussian blur + directional offset equal to blur radius.
The offset shifts the blurred cloud so one side lands outside the letter and the other extends beyond it.

```
feGaussianBlur in="SourceAlpha" stdDeviation="smearBlur*0.4  smearBlur"
feOffset dy=smearDy
feComposite in="whiteFlood" in2="shifted" operator="in"  → white one-sided smear
```

- `stdDeviation="0.4*N  N"` — elliptical: mostly vertical, some horizontal to soften side edges
- `smearDy = −t × maxLetterBlur` — same direction as the radial glow
- Left letters (t<0): smearDy positive → smear trails **below**
- Right letters (t>0): smearDy negative → smear trails **above**
- Centre letters: smearBlur = 0, smearDy = 0 → no effect

**Why not feConvolveMatrix:** a 9-row convolution kernel is 9px at 130px font = 7% of letter height.
Visually imperceptible. The vertical gaussian + offset approach creates ~3σ of visible trail.

---

## Horizontal Taper Blur (key technique)

Adds a horizontal "spreading" effect: letters at the word edges appear to bleed left/right,
centre letters stay crisp.

```
feGaussianBlur in="SourceAlpha" stdDeviation="hBlur  hBlur*0.6"
feComposite in="whiteFlood" in2="h-blur" operator="in"  → white elliptical smear
```

- `stdDeviation="H  H*0.6"` — elliptical: primarily horizontal, 60% as much vertical
  - Without vertical component: sharp horizontal clip at top/bottom letter edges
  - 0.6 ratio gives ~22px vertical fade at default settings — clearly soft
- `hBlur = absT × maxHBlur` — zero at centre, max at edges
- Effect is symmetric left/right (no feOffset) — expands the letter horizontally
- Stacked above the vertical smear and below SourceGraphic in blend chain

---

## Global CSS Blur

**Problem with SVG group filter:** when children already have individual filters, a parent `<g>`
filter cannot correctly capture the full extent of child filter outputs. Attempting
`filterUnits="userSpaceOnUse"` with large absolute bounds still clips.

**Solution:** CSS `filter: blur(Npx)` applied directly to the `<svg>` element.
CSS blur runs post-render on the full composited pixel output — bypasses SVG filter
region constraints entirely. Applied after all per-letter SVG filters are resolved.

```tsx
<svg style={{ filter: ctrl.globalBlur > 0 ? `blur(${ctrl.globalBlur}px)` : undefined }}>
```

Slider range: 0–3 in 0.1 steps. Values above ~1.5 become quite soft.

---

## Irradiation Opacity (key technique)

The white irradiation layer can be dialled from invisible (0) to full (100) independently
of all other layers using `feComponentTransfer`:

```
feGaussianBlur in="SourceAlpha" → feOffset → feComposite(white flood) → irrad-raw
feComponentTransfer in="irrad-raw":
  feFuncA type="linear" slope={irradOpacity / 100}
→ irrad (opacity-scaled)
```

This scales only the alpha of the irradiation result without affecting any other layer.

---

## Filter Blend Chain (v5, per letter)

```
purple bloom (pb)
cyan fringe (cb)
irradiation with opacity (irrad)
vertical directional smear (letter-smear)
horizontal taper blur (h-smear)
SourceGraphic (sharp white letter)

screen(pb, cb)            → colors
screen(colors, irrad)     → glow-base
screen(glow-base, letter-smear) → with-vsmear
screen(with-vsmear, h-smear)    → with-hsmear
screen(with-hsmear, SourceGraphic) → output
```

Screen blend is additive on dark backgrounds — layers only ever brighten, never darken.
SourceGraphic last ensures the sharp white letterform always dominates.

---

## V5 Locked Defaults

```ts
maxPurpleBlur:  18    // purple bloom radius at word edges
minPurpleBlur:  3     // purple bloom radius at word centre
maxPurpleOffset: 45   // purple vertical offset at word edges
maxCyanOffset:  9     // cyan vertical offset at word edges
maxCyanBlur:    17    // cyan blur radius at word edges
minCyanBlur:    0     // cyan blur at word centre (sharp fringe at centre)
irradiationMax: 12    // white irradiation blur at word edges
irradOffset:    9     // radial irradiation direction magnitude
irradOpacity:   46    // irradiation layer opacity (0–100)
maxLetterBlur:  8     // vertical smear magnitude at word edges
maxHBlur:       11    // horizontal taper blur magnitude at word edges
globalBlur:     1     // CSS blur applied to entire SVG output
purpleColor:    '#9333ea'
cyanColor:      '#06b6d4'
```

---

## SVG Canvas Constants (playground)

```ts
TEXT     = 'THE VAULT'
FS       = 130          // font size in SVG user units
VW       = 1060         // viewBox width
VH       = 300          // viewBox height
BASELINE = 210          // text baseline y position
letterSpacing = -2      // SVG letterSpacing attribute
fontWeight    = 700     // Archivo weight
```

These are tuned for the playground canvas. When extracting to the live site nav,
all dimensional values (FS, VW, VH, BASELINE) and filter effect magnitudes must be
rescaled proportionally. The `t`/`absT` position formulas are dimensionless and carry over unchanged.

---

## Filter Region Bounds

Per-letter filter: `x="-300%" y="-600%" width="700%" height="1300%"`
These are generous enough to contain purple bloom (offset ±45), cyan (offset ±9),
and irradiation (offset ±9) at maximum values without clipping.
If effect magnitudes increase significantly beyond current defaults, these may need expanding.

---

## Live Site Integration — Implemented

**File:** `components/logos/HalationLogo.tsx`
**Used in:** `components/logos/ThermalLogo.tsx`, which `components/HeroSearch.tsx` renders — the
Browse masthead. Since 2026-12-11 the masthead shows the logo through that wrapper, which adds
the hover (*Thermal Blur Hover* below) and changes nothing at rest. Nothing else renders the
wordmark: `TopNav` and the sidebar carry no brand by design (see the comments in both files).
**Font:** Archivo 700 is **self-hosted** — `public/fonts/archivo-700-latin*.woff2`, declared by
`@font-face` in `index.html` (`font-display: swap`; see `public/fonts/README.md`). It is not
preloaded; only the body font is. Never add a Google Fonts `<link>` to the live site — it is
render-blocking, and `npm run check:perf` fails on one.

### Scaling approach
The SVG coordinate space stays fixed at `1060×300` with all effect values unchanged.
CSS `width` and `height` attributes on the SVG element control rendered size — the SVG
renderer scales everything proportionally (font size, blur radii, offsets).
Only the CSS-space global blur needs explicit scaling: `D.globalBlur * scale`.

**Props:**
- `scale?: number` — `1` = playground size (130px letters). `~0.19` gives ~25px letters (the
  size it had when it sat in the nav).
- `style?: React.CSSProperties` — overrides SVG element style (e.g. `width:'100%'` for responsive hero use)
- `className?: string`

**Filter IDs** namespaced as `hl-glow-0…7` to avoid collision with playground components.
**Opacity fade** — SVG renders at `opacity: 0` until `document.fonts.ready` resolves + character
positions are measured, then fades to `opacity: 1` over 0.15s. Imperceptible once Archivo is cached.

### Usage in the Browse masthead (by `ThermalLogo`, in a 70%-wide box in `HeroSearch`)
```tsx
<HalationLogo scale={1} style={{ width: '100%', height: 'auto' }} />
// width:'100%' overrides the fixed CSS width from scale
// height:'auto' derives from viewBox aspect ratio (1060:300)
// Wrapped in motion.div for entry fade+slide animation
// Container is max-w-5xl — logo fills 70% of that
```
The masthead collapses to zero height while any search or filter is active, so the wordmark
shows only on the unfiltered Browse view.

Before the Browse redesign (live 2026-10-05) `TopNav` also rendered it at `scale={0.19}` (SVG box
201×57px, glows overflowing the nav via `overflow: visible`). That usage was removed as
duplicate chrome.

### Swapping logos in future
All logo variants live in `components/logos/`. To swap: change the import in `HeroSearch.tsx`
(to drop only the hover, see *Thermal Blur Hover* → Files).
No other files need touching, except the favicon below if the V changes.

### Favicon — the wordmark's V (2026-11-06)
`tools/favicon/build.py` writes `public/favicon.svg`, `public/favicon.ico` (16/32/48) and
`public/apple-touch-icon.png` (180, square corners: iOS rounds them), linked from `index.html`.
It replaced a red serif V that matched nothing on the site. The V is Archivo 700's outline (a
path, so the icon needs no font) with this file's filter at the V's own values (letter 4,
`t = -1/7`) on `#141414`. The owner chose it on a preview page (`~/VaultShots/reports/favicon.html`):
- **V 84% of the square's height**: the glyph is nearly square (671×686 units), so it can fill
  most of the icon. At 90–96% the glow is cut at the edges.
- **Glow 2×**: purple and cyan blur and offsets, and the irradiation, doubled. At the site's own
  values the glow is under a pixel wide at 16px and the icon reads as a plain white V.
- **Slightly rounded corners** (12.5% of the side); no header light (the masthead's red radial
  smudges at 16px).

The `.ico` is listed with `sizes="32x32"` so Chrome keeps using the SVG. The PNG and ICO are
rendered by headless Chromium, so they match what a browser draws from the SVG.

---

## Thermal Blur Hover (v6) — live since 2026-12-11

A hover treatment for the wordmark, after the tutorial "Blur Displacement Tutorial | Thermal Blur
Text Animation in After Effects". At rest the page shows the logo unchanged. Under the cursor the
letters melt: white-hot cores, then cream, yellow, orange, red and a blue halo, with edges that
sway like flame and film grain in the colours. The heat trails the cursor and cools behind it.
The owner set the numbers by eye on the playground page and asked for it on the site the same day.

### Files

| File | What it is |
|---|---|
| `components/logos/HalationLogo.tsx` | The logo. **Unchanged** by any of this, and still what is on the page at rest |
| `components/logos/ThermalLogo.tsx` | What `HeroSearch` renders: `HalationLogo` with a canvas laid over it. Decides whether the hover runs at all, and fetches the engine when the browser is idle |
| `components/logos/thermalEngine.ts` | Everything else: the shaders, the pictures they sample, the pointer and the frame loop. `THERMAL_DEFAULTS` holds the site's numbers. Its own chunk (7.7 KB gzipped), never in the first load |
| `_playground/branding/v6-thermal-blur.tsx` | The tuning bench: renders the live `ThermalLogo` and hands it sliders. Any control can be set in the address (`?mode=intro&blur=20`) |

**To go back to the logo with no hover:** in `components/HeroSearch.tsx`, render
`<HalationLogo scale={1} style={{ width: '100%', height: 'auto' }} />` where `<ThermalLogo />` is
(the line is kept there in a comment) and import it again. That is the page exactly as it was:
the masthead's layout was measured the same to the hundredth of a pixel before and after, and the
resting logo's pixels match the old site's. The two thermal files can stay or go.

**To change the look:** `npm run dev`, open `/playground/branding/v6-thermal-blur`, move the
sliders, copy the line of values under them into `THERMAL_DEFAULTS`.

### Where the hover runs

Only with a mouse (`hover: hover` and `pointer: fine`), never with the "reduce motion" setting,
and only with WebGL2. Everywhere else — phones, tablets, a browser without WebGL2 — the page has
`HalationLogo` and an empty, invisible canvas. The engine also checks its own picture of the logo
against the word before it starts (`agreement`): a browser that draws the SVG image without its
font or filters would make the swap from SVG to canvas jump, so there the hover never starts.
The canvas draws only while warm (from the first movement over the logo until the heat has gone);
at rest nothing runs.

### The After Effects stack, and what stands in for each layer

| Tutorial layer | Its settings | In `thermalEngine.ts` |
|---|---|---|
| Text | White on black | The word drawn on a 2D canvas at the letter positions read from the SVG |
| Blur_Map | Black ellipse, box blur 125, scale 0 → 100% over 50 frames, `wiggle(1,30)` | A low-resolution heat buffer the cursor stamps into; it spreads a little and cools (`HEAT_FS`). The `intro` mode uses the tutorial's growing circle instead |
| Camera Lens Blur | Radius 80, radius read from the blur map | Seven pre-blurred copies of the word (each half the size of the last); the shader mixes the two either side of the blur it needs (`lumAt`) |
| Displacement Map ×2 | Fractal noise, +100 then −100 | The same two steps along the diagonal, from simplex noise that evolves in time (`fnoise`) |
| Noise Alpha, Colorama | Squared random; 8 colours | Grain applied before the colour ramp, then the ramp (`ramp`) |
| Glow ×2, Curves, Noise | Threshold 60%, radius 43, 0.4; 10% mono | Two wider blurs of the hot colours added back; a gamma; a last light grain |

Colours, from the video's description, darkest to brightest: `#000000 #214F89 #4A8497 #E5504C
#EF7E01 #F9BA3B #FDEBD1 #FFFFFF`.

### The owner's values (2026-12-11)

`blur: 24, radius: 38, feather: 99, cool: 0.8, disp: 14, noiseScale: 139, noiseContrast: 1.1,
noiseSpeed: 0.49, drift: 0.41, glow: 0.45, grain: 0.22, gamma: 1.02`, heat following the cursor
(`mode: 'cursor'`). A small, soft-edged heat that melts a letter or two deeply, in slow swells.
The first draft's values, fitted to the video's frames, were wider and busier (`blur 16, radius
120, feather 100, cool 0.9, disp 14, noiseScale 90, noiseContrast 1.5, noiseSpeed 0.28, drift 0.5,
glow 1, grain 0.14, gamma 1.12`).

### Key decisions

- **`HalationLogo` is wrapped, not edited.** `ThermalLogo` finds its SVG in the DOM and reads the
  letters' positions, font size and soft-focus blur from it, so the logo file needs no hooks and
  reverting is one line.
- **Scale by stroke width, not by cap height.** The tutorial's letters have a 60 px stroke under an
  80 px blur. The same ratio on Archivo 700's ~22-unit stroke gives a Gaussian sigma near 15 logo
  units. Scaling by cap height (sigma 11) left the letters crisp with a thin outline.
- **The two displacement passes almost cancel when the noise is smooth.** The net shift is
  `d·(n(p) − n(p + d·n(p)))`, so it grows with the noise's contrast, not only with `d`. Smooth
  low-contrast noise needed `d` so large that it tore the word; near-binary noise with fine octaves
  shredded it. What works: one low octave, moderate contrast, `d` around 14.
- **Ramp positions are fitted by eye**, `[0, .10, .22, .36, .52, .68, .84, 1]`, to the band widths
  in the video's frames. The tutorial's Colorama wheel is not evenly spaced and its exact stops are
  not published.
- **The heat is composited over the rest logo, never swapped for it.** A crossfade left a visible
  arc where the halation glow was cut at the heat's edge. The rest logo is rasterised once (SVG →
  image with the font embedded → canvas) and stays underneath; it fades only where the letters are
  well alight.
- **Gaussian, not a lens disc.** The pyramid blur has soft tails where the tutorial's octagonal
  iris has a harder shoulder. Close enough at this size; a true disc blur would cost many more
  samples per pixel.
- **The canvas hangs from a zero-height anchor**, sized by percentage margins. The SVG is an
  inline element, so its wrapper is a few pixels taller than it (the line's descent); a canvas
  sized against the wrapper's height would sit stretched.
- **The playground declares Archivo again by its full path.** The page's `@font-face` rules use
  relative URLs that do not resolve from `/playground/…`; the last rule for a family wins.
- **Tailwind does not read `_playground/`**, so the page's own chrome is inline styles.

### Measured (2026-12-11, headless Chromium on this Mac's GPU)

- 61 frames a second while hovering, at the site's size on a 2× screen (canvas 1677×676).
- Building the pictures takes about 100–120 ms, once, when the browser is idle after load (and
  again after a resize). It is the one cost a mouse visitor pays without hovering.
- The first load grows by about 0.5 KB gzipped (the wrapper); `npm run perf -- --quick` passes
  as before (drawer open 32 ms at 1×, 157 ms at 4×; heap 17 MB).
- **Not tested:** Safari and Firefox (Chromium only), and any real phone or tablet (where the
  hover does not start).

## Versions

| File | Description |
|---|---|
| `v1-logo.tsx` | Font comparison scaffold (Bebas Neue vs Archivo Black) |
| `v2-halation-svg.tsx` | Global SVG filter on whole word, single filter, live controls |
| `v3-halation-per-letter.tsx` | Per-letter radial aberration, symmetric Gaussian letterform blur |
| `v4-halation-per-letter.tsx` | Added one-sided vertical smear (feGaussianBlur+feOffset), horizontal taper blur, global CSS blur, irrad opacity |
| `v5-halation-per-letter.tsx` | **Live (the logo at rest)** — v4 with tuned defaults, horizontal blur vertical ratio raised to 0.6 for soft top/bottom edges |
| `v6-thermal-blur.tsx` | **Live (hover)** — tuning bench for `components/logos/ThermalLogo.tsx`: the logo at rest; under the cursor the letters melt into a heat-map (WebGL). See *Thermal Blur Hover* |
