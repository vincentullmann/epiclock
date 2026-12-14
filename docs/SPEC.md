# epiclock spec

A clock whose current time is drawn by Fourier epicycles: chained rotating circles whose tip traces the glyphs of the time string.

## Decisions (grilling session, 2026-12-14)

| Area | Decision |
|---|---|
| Stack | Vite + TypeScript, vitest, deployed to GitHub Pages on push to `main` |
| Engine | DFT of a resampled path, terms sorted by radius (amplitude). Reimplemented from the earlier STRAY artifact. Do not copy dynamicmath.xyz code (CC BY-NC-SA) |
| Timing | One loop = exactly 1 minute, synced to wall clock, so frequency k = k rpm. In HH:MM:SS the SS group has its own 1 s loop |
| Glyph source | Outline fonts (opentype.js, contours sampled) and single-stroke Hershey fonts. Contours joined by hidden pen-up jumps |
| Fonts | Curated bundled list (~8-12 OFL fonts, outline + stroke) plus TTF/OTF upload |
| Formats | Pluggable `formatter(time) -> string`: HH:MM, HH:MM:SS, 12h/24h, timezone. Humanized English: 5-min steps ("ten past ten") and exact minute. Other languages: v2 |
| Circle count | One total, split across chains by path length |
| Side table | # / group / radius / speed in signed rpm, sorted by radius |
| Interaction | Hover highlights a circle on canvas and table. Click zooms in and follows it. Esc / click again / drag releases. Wheel/pinch zoom, drag pan |
| Style | Colours (bg, circles, trail, highlight), line widths (circles, trail), theme presets (incl. STRAY black/white/red), ghost fill toggle (off by default) |
| Readability | **Partial**: only the current trace is drawn (no ghost, no persisted previous minute) |
| Chain mode | Both kept as a user-selectable setting: **one chain** (default for now) and **per group** (HH, `:`, MM). Circle budget split across chains by path length; on rollover only changed groups rebuild |
| Layout | Anything for v1, polish later |

## Open

- Humanized granularity: 5-min steps vs exact minute (prototype #7).
