# F2.3 implementation report

Implementation commit: `9a43fa5` (`feat: compose editorial atlas prints in viewport`).

## Outcome

Implemented viewport-bound editorial album composition and the complete inline `#photo-albums` catalogue. Album prints use a single native canonical anchor; the map menu remains the only dialog. Responsive sizing is applied to map prints and their inert measurement probes together (17rem desktop cap, 12rem cap through 600px). Composition slots and the candidate limit remain unchanged. Empty chart space remains available to fit the heading, controls, and attribution disclosure.

## RED / GREEN

- Pure layout review regression: `slots: [null]` and null print measurements originally threw; added characterization and made invalid/null inputs fail closed. Targeted pure-layout suite: 7/7.
- Task 2 focused RED exposed missing composition, obsolete album-sheet expectations, and changed inline catalogue semantics; tests were updated to characterize the approved F2.3 interaction model.
- Focused photography suite: `npx vitest run custom/photography` — 9 files, 31 tests passed.
- Full suite: `npx vitest run` — 123 files passed; 995 passed, 3 skipped.
- Atlas prebuild gate: deterministic, 200647 bytes.
- `npm run build`: passed, Vite 8.1.3; 131 modules transformed.
- `git diff --check`: passed.

## Browser QA

Chrome against an isolated local fixture proxy (8 synthetic albums, local SVG covers); no production endpoint, private bucket, or real photo was used. The chart stage matched CSS viewport dimensions and had no horizontal page overflow in all samples.

| Viewport | Prints placed in map | Measured map-print rects (x, y, w, h) | Notes |
| --- | ---: | --- | --- |
| 390×844 | 1 | `(6.8, 149.6, 192, 269.1)` | At least one print fits after mobile sizing. |
| 1440×900 | 2 | `(854.7, 47.3, 272, 273.2)`, `(717.1, 465.3, 272, 273.2)` | Remaining slot candidates collide with chart heading/controls/attribution or bounds. |
| 844×390 | 0 | — | The unchanged slot footprints either cross stage bounds or overlap the tall heading, controls, or attribution disclosure. |
| 320×568 | 0 | — | Candidate footprints cannot clear stage bounds and reserved UI at this width. |

Menu-to-catalogue interaction: the menu closed, focus moved to `h2#photo-albums-title`, and the heading scrolled to viewport y=0. The catalogue contained all 8 fixtures. Measurement confirms one print at 390×844, and the reserved-UI rectangles are the actual heading, “Tutte le serie” link, compass button, and attribution disclosure—not the whitespace around their wrappers.

## Boundaries

No real-device test, 200% zoom/reflow assessment, production API or bucket request, staging, deploy, Cloudflare write, push, or main-checkout mutation was performed. F2.5 remains responsible for the broader QA matrix. No external data routes or album backend contracts changed.
