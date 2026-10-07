# SDD ledger — plan: docs/superpowers/plans/2026-10-05-photography-f2-2-geographic-artwork.md

2026-10-07: F2 package and T01–T04 approved by Davide. One Luna 6 for the entire plan, then Codex review; user overrides per-microtask agents/reviewer agents. No remote mutations.

Base: 4bcc450. F2.1 APPROVED, frozen inputs verified independently (5 hashes, 196,204 samples). Contract ruling: fitAtlasViewport width/height are viewport dimensions; fitted frame = frame dimensions multiplied by scale.

Preflight: Task 1 generates the geometry/frame consumed by Task 2; every layer and label uses the same transform. F2.3 later owns full-viewport composition; do not implement it here. Bathymetry thresholds must not stroke domain/NoData boundaries. Geometry incl. masks must fit 150 KiB gzip; unmet budget or credible source mismatch requires STOP, not silent threshold/source changes.

- Task 1: complete (commit `c7230ec`; tests `npx vitest run scripts/maps/build-bathymetry.test.js scripts/maps/build-atlas.test.js` → 8 passed; `atlas:build` + `atlas:check` byte-identical; generated geometry before Task 2 199930 bytes / 65743 bytes gzip).
- Task 2: implementation complete, awaiting Codex review (commits `56b3b87`, `04e49ea`). Saddle fix after independent finding: exact 2×2 alternating-valid-cell regression; asymptotic decider + deterministic tie pairing; checked threshold-equality degeneracy. Stage integration masks depth layers to the valid footprint and inverse Natural Earth land, fixes CSS exclusion rect contract, and avoids unstable/default label updates. Added loader validation and HTTP/shape-error/abort/late-response tests. Full suite 1015 passed, 3 skipped; production build green. Browser screenshots captured at 390×844, 1440×900, 844×390; local Chrome only, Google Fonts request blocked, no other external origins. Generated geometry 200647 bytes, gzip 65824 bytes (64.3 KiB), SHA-256 `022688b56d73fb362c4f2d8862c0dcaba59a764570f6b5f6b83560e94be04fba`; deterministic check passed.
- Codex review: APPROVED 2026-10-07. Independent 52 focused tests passed, atlas:check exit0 deterministic 200647 bytes, diff/worktree clean; inspected desktop screenshot and fixes for masks, geographic interpolation, saddle crossings, label rectangle contract and loader recovery. No blocker left in F2.2 scope. Landscape height and attribution reserved area explicitly handed to F2.3; integrated/browser/budget/manual gates remain open.

Open external gates: real private buckets, configured protections, possible message migration, full staging verification.
