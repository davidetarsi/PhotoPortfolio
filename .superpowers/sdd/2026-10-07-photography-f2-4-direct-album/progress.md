# SDD ledger — plan: docs/superpowers/plans/2026-10-07-photography-f2-4-direct-album.md

Davide authorized whole F2 package on 2026-10-07. Workflow override: one Luna6 for all three tasks of this plan, then root Codex review; no further agents, no remote writes. Isolated worktree and branch unchanged. Input checkpoint `2ebe9f6`, F2.1–F2.3 APPROVED.

Interface preflight: map/catalogue use native canonical anchors; shared gallery extraction must preserve existing standalone lifecycle/events and PhotoGrid639/640. Pure resolver lives in `src/pages/album-logic.js`, not bootstrapping `album.js`; custom accesses only public src/api. Raw normalized albumSource and r2PublicUrl come from entry, not cover cards. Viewer must mount in the same native dialog, outside inert grid/header. Controller distinguishes own session entry from allowed slug validity and never blindly goes back on foreign state.

- Task1 core gallery/lightbox: complete (a400f48). RED observed in Lightbox/API tests; focused regression command `npx vitest run src/components/AlbumGallery.test.js src/components/Lightbox.test.js src/pages/album.test.js src/api/index.test.js src/core/default-slots.test.js src/core/custom-slots.test.js src/core/events.test.js src/core/page.test.js` → 8 files passed, 56 passed, 1 skipped. `git diff --check` clean.
- Task2 async content/bridge/paper overlay: complete (aec2c3a). RED observed for missing modules and dialog inert contract; focused regression `npx vitest run custom/photography/album custom/ui/PersonalDialog.test.jsx custom/photography/entry.test.jsx src/pages/album.test.js src/api/index.test.js` → 7 files passed, 43 passed.
- Task3 canonical history/integration/browser: complete (local commit pending root review).
- Root review: pending.

Task 1: Ruling: defer the plan checkpoint build to the single final build — coordinator explicitly requested one full-suite/build run at the end — risk is discovering a build-only issue later rather than per task.
Task 1: complete (commit 2ebe9f6..a400f48, tests: focused core regression → 56 passed, 1 skipped; build deferred to final).
Task 2: Ruling: defer the plan checkpoint build to the single final build — coordinator requested one full-suite/build run at the end — risk is discovering a build-only issue at final verification.
Task 2: Ruling: focus the closed photo's grid trigger with preventScroll — required to restore the location without moving the album scroll owner.
Task 2: complete (commit a400f48..aec2c3a, tests: `npx vitest run custom/photography/album custom/ui/PersonalDialog.test.jsx custom/photography/entry.test.jsx src/pages/album.test.js src/api/index.test.js` → 43 passed).

Task 3: Ruling: `SeriesList.jsx` also forwards the managed click handler because catalogue anchors are a distinct consumer from map prints; links remain canonical/native when modified or unmanaged.
Task 3: Ruling: bridge passes API `texts` and synchronously toggles grid `inert` before React state updates, so lightbox focus can return to the trigger without the still-inert race.
Task 3: Ruling: after native dialog removal, focus restoration waits for the origin pathname (`setTimeout` polling bounded to 20 × 16ms), skips if a new dialog is open or focus has moved elsewhere, and checks trigger connection/inertness; Chrome had reset focus to `body` after the synchronous PersonalDialog cleanup focus.
Task 3: Ruling: if the owned state marker is replaced by a foreign state while URL still matches the active album, `close()` restores only the origin URL with `replaceState`, preserving the foreign state and never calling Back. If URL has moved elsewhere, it is left untouched. If an origin primitive state has since gained foreign fields, remove only the marker and preserve those fields.
Task 3: Ruling: map print counts in browser captures are diagnostic snapshots of async collision/placement, not a product invariant. At 390px earlier captures reported one vs two prints depending on layout settle timing; no print count is hardcoded and the catalogue remains a direct open path.
Task 3: complete (history, link integration, async focus settlement, top-layer and standalone browser QA).

Final verification (current implementation): focused history/navigation/PhotoAtlas → 27 passed; final `git diff --check && npm test && npm run build` → 129 test files passed, 1045 passed / 3 skipped; geometry check deterministic (200647 bytes); Vite production build succeeded. Actual Chrome channel Playwright: `.superpowers/qa/photography-f2-4/browser-report.json` PASS; routes `/fotografia` and `/qa-gallery`; 1440×900, 390×844, 844×390, 639×844, 640×844; 8 synthetic albums and real generated atlas geometry. Verified one native modal with viewer inside dialog, Escape photo→grid trigger (not inert), Escape album→original print after settled activeElement, Back/Forward reopen/close, modified Meta click remains native, standalone direct path + reload, grid columns 1 at 390 and 2 at 640. Screenshots: `atlas-{1440x900,390x844,844x390,639x844,640x844}.png`, `album-after-photo-escape-1440x900.png` (album after closing photo, not viewer-open), `standalone-390x844.png`. No real photo data used.

External gates remain: real private buckets, configured protections, possible message migration, complete staging verification. Manual device/VoiceOver/real200%zoom/esthetic acceptance remain separate.

External gates remain: real private buckets, configured protections, possible message migration, complete staging verification. Manual device/VoiceOver/real200%zoom/esthetic acceptance remain separate.
