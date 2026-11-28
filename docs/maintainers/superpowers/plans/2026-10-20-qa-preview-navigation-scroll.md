# QA preview navigation and scroll — Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development task-by-task. One Luna6 implementer at a time; Codex performs both task and final reviews. No nested/reviewer agents. Steps use checkbox syntax.

**Goal:** Eliminate the preview-only navigation obstruction and diagnose/fix the slow-photography scroll failure without weakening the journeys or reusing the consumed VPS authorization.

**Architecture:** Keep draft-preview decoration in the Vite serve-only plugin; normal site components and published assets are not redesigned. Keep journey actions and subsequent geometry-readiness setup separate: the suite may restore its measurement viewport only after retaining the genuine journey outcome. Root writes/reviews; Luna alone changes implementation and runs checks.

**Tech Stack:** Existing Node>=22.12, Vite, Vitest and Playwright1.63.0; installed local Chromium/Chrome, optional already-installed WebKit. No dependency changes.

**Spec:** [P3 findings](../../qa/2026-10-19-qa-runner-p3-chromium-pilot.md), [QX2 contracts and previous findings](../../qa/qx2-journeys-review.md). The20October [delivery receipt](../../qa/2026-10-20-qa-runner-p3-report-delivery.md) supersedes only the historical report-transfer blocker, not the failed tests.

## Global Constraints

- Existing linked worktree `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`, branch `codex/personal-autonomous-prep-2026-10-05`; preserve unrelated edits. No push/merge/deploy or cleanup of prior evidence.
- Local-only implementation and loopback fixtures. No SSH/VPS, AppArmor, credentials, real contact submissions, external navigation, publishing, new browser downloads or OS changes. Missing local runtime is a named blocker, not permission to install.
- Preserve draft warning text, role/status label, noindex/nofollow, no-store, preview allowlists/deep links and serve-only behavior. Do not disable pointer events, hide/remove the warning, force clicks or change production nav just to pass preview tests.
- Retain actual FAIL/NOT_RUN/UNVERIFIED, catalog mapping, negative-control failure, axe scans, reduced-motion and geometry/focus checks. Do not release the slow fixture before its loading journey, skip assertions, increase existing timeouts or reinterpret HTTP200 as PASS.
- Store red/green reports in distinct directories below this plan's ignored SDD workspace; no overwrites. Report exact command, version, exit, case/error counts and covering source revision.
- No root implementation or duplicate execution of Luna's passing tests; root reviews diff, raw outputs and artifacts. Commit intended changes once verification is green; if not green, keep failure explicit and report. No extra model/reviewer seats.

## Review Focus

1. At390×844 and1440×900 both preview nav and warning remain visible at rest; while scrolling the warning passes underneath the fixed nav without intercepting its links (Task1 browser plus markup regression).
2. Preview decoration must not leak to production/build, remove privacy headers or duplicate banners on repeated transforms (Task1 Vitest/integration).
3. Slow journey must retain usable menu, Escape focus and catalogue navigation before fixture release; viewport reset must not erase its result or request a reload (Task2 regression/browser).
4. A permanently non-top viewport must still fail with useful diagnostics; no silent PASS from missing/invalid metrics (Task2 regression).
5. Error/empty photo states, album overlay focus restoration and deliberate missing-project negative control remain truthful (Task2 covering journeys and final browser report).

## Task 1: Preview banner layout and real navigation

**Files:** Modify `scripts/projects-preview-server.js`, `scripts/projects-preview-server.test.js`; create `scripts/projects-preview-scroll.browser.test.js` as an explicit `RUN_PROJECTS_PREVIEW_BROWSER=1` opt-in real-browser regression (default unit runs skip it without browser launch or listener). Extend `scripts/projects-preview.integration.test.js` only for applicable privacy/serve-only regression. Read `custom/navigation/personal-nav.css` (fixed header top0, z-index100) but do not change production layout. Report `task-1-report.md` in this plan's SDD workspace.

**Interfaces:** Preserve `createDraftPreviewPlugin(catalog)` and `transformIndexHtml.handler(html, context)`, including the exact warning `Bozza locale — contenuti e cover da approvare. Questa preview non pubblica i progetti.`. Produces a preview shell with ordinary pointer-clickable nav and an unobscured readable warning.

- [x] Verify clean baseline and existing dependencies; run covering Vitest files before edits. Record baseline commit and any pre-existing failures without silently repairing unrelated code.
- [x] RED: run `QA_BROWSER_CHANNEL=chrome node scripts/qa/public-pages-browser.js --engine chromium --only journey-global-navigation --out <workspace>/task-1-red`. Use the installed bundled Chromium instead if Chrome is unavailable, recording the selected engine/version; do not download. Retain trace showing the warning intercepts links, with banner/nav rectangles and hit-test evidence at both sizes. A browser failure unrelated to interception is not this regression.
- [x] Add failing regression assertions for the serve-only warning layout, single injection, preserved copy/status/privacy and deep-link shell. Keep tests behavioral: markup-only assertions do not replace browser hit-testing.
- [x] Implement the minimal preview-only spacing/stacking correction so the fixed navigation does not overlap the warning. Preserve the warning in normal readable flow; no click-through/force-click workaround, banner removal or broad CSS redesign.
- [x] GREEN: rerun covering Vitest; repeat the same targeted browser command into `task-1-green`. Both global-navigation required cells must PASS, warning readable and ordinary clicks functional. Also prove hit-tests and ordinary nav clicks while scrolling the warning through the fixed-nav band at both widths, with distinct red/green evidence. Margin alone with a higher banner stacking layer is insufficient. Capture rectangles and scrollY; the warning may naturally scroll behind the fixed header, but must not obstruct navigation.
- [x] Self-review and report exact red/green evidence; commit only task files after green checks. Codex reviews spec and quality before Task2. The known photography-loading failure remains open and is not a reason to edit unrelated code here.

## Task 2: Diagnose slow journey scroll and preserve readiness

**Files:** Modify `scripts/qa/public-pages-browser.js` at the slow `journey-photo-loading` branch. Cover `scripts/qa/journeys.test.js` and/or a focused new `scripts/qa/journey-viewport.test.js`; if a reusable reset is needed, create `scripts/qa/journey-viewport.js` exporting `restoreJourneyViewport(page, { timeout = 3000 } = {}) -> Promise<void>`, used only for post-journey measurement setup. Do not extract the entire runner. Production photography files are read-only unless Codex reviews a concrete proven application defect first. Report `task-2-report.md` in this plan's workspace.

**Interfaces:** `runJourneys({page,baseUrl,engine,scenario})` records the real journey before the reset. `installFixtures(...)` keeps the API gate slow until the loading journey is complete. Reset, if extracted, waits for the existing3s bound and throws on failure; diagnostics record URL/hash, active element, scrollX/Y, stage rectangle and document viewport before/after. No new public application API.

- [ ] RED/diagnosis: after Task1 review, run current default Chromium smoke into `task-2-red` using `node scripts/qa/public-pages-browser.js --engine chromium --out <workspace>/task-2-red` (same optional installed Chrome channel). Default selection includes loading/error/empty/negative-control scenarios; do not use `--only journey-photo-loading`, which currently selects no case. Record scroll/focus/hash/stage measurements around the failing reset. Correlate catalogue click, hash navigation/focus, layout and fixture timing; do not assume the cause from the timeout alone.
- [ ] Write a short evidence-backed causal diagnosis in the report before implementing. If not reproduced, use a local minimal reproduction with the same slow gate and real browser; do not declare fixed from mocks or tune timeouts. Report unresolved cause instead of guessing.
- [ ] Write a failing regression for the demonstrated cause, and a negative case proving reset failure cannot pass. If extracting `restoreJourneyViewport`, test bounded waiting/error propagation and retained diagnostics, while the real-browser case proves actual scrolling. Keep existing journey state/error/empty tests.
- [ ] Implement only the smallest causal correction in the test setup/reset. It may stop interference from the suite's own focus/hash/scheduling only with recorded evidence; it must not bypass or alter the user-facing journey, globally patch scroll behavior, reload the slow route or release pending API early. If a real app defect is demonstrated, send Codex the specific file/cause before changing application code.
- [ ] GREEN: covering Vitest and default Chromium smoke into `task-2-green`; full report must have no unexpected errors and the deliberate negative control must still report its expected FAIL with `passes=true`. Inspect loading/menu/focus/geometry outcomes, not just launcher exit.
- [ ] Final local validation once: `npm test`, `npm run build`; optional installed WebKit focused run only if it adds covering evidence, without installation and never as Safari acceptance. Report raw logs and exact exits; no claim of a new Linux pinned/VPS result.
- [ ] Self-review, commit green intended files and return concise evidence to Codex. Codex performs final combined diff review, updates roadmap and writes a versioned local remediation report linked to the immutable P3 failure. No alteration/replacement of the historic failed artifacts or remote Markdown copy.

## Completion and remaining gates

**Execution checkpoint20October:** Task1 implemented/reviewed, commits2ba6ebc/09cea76 (one review fix round for scrolled stacking). Task2 diagnosis delivered, but timeout NOT_REPRODUCED on local Chrome155; equivalent PlaywrightChromium153 missing, no speculative fix. Default smoke PASS and build PASS; full unit FAIL on inventory-cap timeout, isolated15/15PASS. Task2 repair criteria remain open. See [final review](../../qa/2026-10-20-qa-preview-remediation-review.md), including evidence-preservation deviations. No new VPS run or implicit authorization.

Both local repairs require causal evidence, regression tests and actual browser interaction; unavailable evidence is UNVERIFIED/BLOCKED, not PASS. Complete means local remediation reviewed, not full P3, permanent P2, QA04, P4, release or human acceptance. A later pinned VPS rerun needs its own reviewed packet and authorization. The existing user instruction authorizes preparing this plan and proceeding serially without an additional courtesy approval pause.
