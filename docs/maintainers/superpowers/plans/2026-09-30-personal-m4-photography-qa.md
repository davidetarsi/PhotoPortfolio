# Personal photography M4 — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Verify and, where evidence shows a defect, correct the M2–M3 photography experience so `/fotografia` works responsively, accessibly, and with real staging data without regressing existing album pages.

**Architecture:** M4 is a quality gate, not a redesign. Keep the personal `PhotoAtlas` React component and existing Worker/R2/template contracts; add targeted regressions, perform browser and assistive-technology checks, and repair only demonstrated defects. Separate reproducible local checks from the final staging check, because local Vite does not prove Worker/API/R2 behavior.

**Tech Stack:** Existing React 19, Vitest/jsdom, Vite, scoped CSS, Cloudflare Worker/R2 version preview, desktop/mobile browser, macOS VoiceOver. No new runtime dependency.

**Spec:** `docs/roadmaps/2026-09-29-sito-personale-fotografia-prima-software.md` (M4); `docs/superpowers/specs/2026-09-21-software-photography-portfolio-architecture-design.md`; M2/M3 plans in this directory. Accessibility reference: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), especially [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [text resizing](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), [contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html), and [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

## Global Constraints

- Work from clean concept commit `e17b13f` on `codex/personal-photography-m4-qa`, a verified descendant of M3 `86f3a45`; re-check refs before starting. The personal M2/M3 work is not yet on `staging`.
- Do not use, reset, stash, or clean the dirty local `PhotoPortfolio/staging` checkout. Create/reuse an isolated worktree for implementation; carry this untracked plan into the implementation branch explicitly if it is to be versioned.
- Scope: personal `/fotografia`, plus read-only regression checks of `/`, `/about`, album/gallery routes, and template chrome. No `PhotoPortfolioTemplate`, Worker API, R2 schema, dashboard, Terraform, or production changes unless a discovered blocker is separately approved.
- Keep every album's visible direct anchor at `/<album-slug>` and the distinct selection button; no route migration, invented series, fake photo, or fabricated editorial text. `aria-pressed` must expose selection and SVG chart lines remain decorative.
- Preserve the existing photo-first composition and the shared nav/footer. At 320 CSS px the page must reflow without horizontal document scrolling; at 200% browser zoom, text and controls must remain legible and operable.
- Use WCAG 2.2 AA as the audit target: normal text contrast at least 4.5:1, large text and meaningful non-text UI at least 3:1; focus visible and not obscured. The project design target for interactive hit areas is 44×44 CSS px, stricter than the WCAG AA minimum of 24×24 CSS px.
- Respect `prefers-reduced-motion`; there is currently no reason to add motion. Keep network/data failures honest and navigable.
- Staging content is separate from production and may be empty. Never copy photos from production or upload any user's image without approval. No push, PR update, merge, staging publication, or production deploy is authorized by this plan alone.
- An unavailable staging deployment, missing staging album/photo, or inaccessible browser test is **unverified**, not a pass and not automatically an application bug. Mark M4 partially complete until the staging gate runs.

## Starting point and file map

The concept branch contains `custom/photography/PhotoAtlas.jsx`, `PhotoAtlas.test.jsx`, `photo-atlas.css`, `entry.jsx`, and `entry.test.jsx`. The latest review recorded 592 passing tests, one skipped test, a passing build, and browser checks at 390/1280 px without runtime photos; those are prior evidence, **not** M4 sign-off. The real R2 photo, staging album data, 200% zoom, and reduced-motion behavior remain unverified. Re-run baseline checks on the actual execution branch.

| File | M4 responsibility |
| --- | --- |
| `custom/photography/PhotoAtlas.test.jsx` | Durable structural regressions for zero/one/many albums, distinct controls, names/relations, and unchanged direct URLs. |
| `custom/photography/entry.test.jsx` | Runtime-data, error, shared-shell and cleanup regression checks where the existing harness can prove behavior. |
| `custom/photography/PhotoAtlas.jsx` | Modify only for a demonstrated semantic or behavior defect, with a failing test first. |
| `custom/photography/photo-atlas.css` | Modify only for measured reflow, contrast, focus, hit-area, zoom, or reduced-motion defects. |
| `docs/qa/2026-09-30-personal-m4-photography.md` | New durable QA record: commit/URL, test results, per-viewport evidence, accessibility results, defects and disposition, staging gate. |
| `docs/qa/screenshots/photography-m4/` | Four optimized, privacy-safe viewport captures **only if** they can be stored without excessive repository growth; otherwise link stable external artifacts from the QA record and state why they are external. |

## Review Focus

1. **No, one, and more than three albums:** zero gives a useful state; one gives no misleading “next”; all albums remain directly reachable. Task 1 tests and Task 2 browser check.
2. **Small viewport/zoom with long real titles:** no horizontal document scroll, clipped CTA, overlapping focus outline, or hidden link at 320 px and 200% zoom. Task 2 measured browser checks.
3. **Keyboard and screen reader:** selecting a series does not navigate; its button announces state, direct link opens the intended album, and every focused control remains visible. Task 2 VoiceOver/keyboard traversal.
4. **Contrast and motion:** actual foreground/background combinations meet the thresholds above, selection is distinguishable without color, and reduced-motion does not conceal information. Task 2 recorded measurements.
5. **Real staging data versus synthetic tests:** the hero image fully loads, the album API returns the expected staging records, and the direct album page works; an empty bucket or broken request cannot be reported as success. Task 3 integration gate.

---

### Task 1: Lock down behavior and establish a reproducible baseline

**Files:** Modify `custom/photography/PhotoAtlas.test.jsx` and, only if an uncovered entry regression is found, `custom/photography/entry.test.jsx`. Create the QA record in `docs/qa/2026-09-30-personal-m4-photography.md`.

**Interfaces:** `PhotoAtlas({ site, cards, albumsError })`; `cards` is an array of `{ slug, title, description, coverUrl }` or `null`. M4 does not alter this contract. Tests use the existing `render()` / `renderWithRoot()` helpers and React `act`.

- [ ] **Step 1: Verify the execution base.** Record `git status --short --branch`, `git rev-parse HEAD`, `git merge-base HEAD e17b13f`, and whether the worktree is clean except for this imported plan. Stop if HEAD does not contain the reviewed concept commit; do not silently switch to local `staging`.
- [ ] **Step 2: Run baseline.** Execute `npm test`, `npm run build`, and `git diff --check` from the isolated worktree. Record counts, exit codes, and any pre-existing skip. A broken baseline is diagnosed before claiming an M4 regression.
- [ ] **Step 3: Add three focused assertions to `PhotoAtlas.test.jsx`.** They should exercise current M3 behavior (not force a failure artificially):

```jsx
it('has one album link and no next action for one real card', async () => {
  const el = await render({ cards: [cards[0]] });
  expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href')))
    .toEqual(['/sport']);
  expect(el.querySelector('.photo-atlas__next')).toBeNull();
  expect(el.querySelector('.photo-atlas__select')?.getAttribute('aria-pressed')).toBe('true');
});

it('connects each selection button to the one editorial panel', async () => {
  const el = await render();
  expect(el.querySelectorAll('#photo-atlas-series-panel')).toHaveLength(1);
  for (const button of el.querySelectorAll('.photo-atlas__select')) {
    expect(button.getAttribute('aria-controls')).toBe('photo-atlas-series-panel');
    expect(button.textContent.trim()).not.toBe('');
  }
  expect(el.querySelector('#photo-atlas-series-panel')?.getAttribute('aria-labelledby'))
    .toBe('photo-atlas-series-title');
});

it('keeps the empty state operable without an invented series', async () => {
  const el = await render({ cards: [] });
  expect(el.querySelector('.photo-atlas__select')).toBeNull();
  expect(el.querySelector('.photo-atlas__panel')).toBeNull();
  expect(el.querySelector('.photo-atlas__message a')?.getAttribute('href')).toBe('/');
});
```

- [ ] **Step 4: Run `npm test -- custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx`.** Expected: pass on M3, unless a real defect is exposed. A failed assertion needs root-cause analysis; add a failing regression for the precise defect before changing production code.
- [ ] **Step 5: Start the QA record** with the exact commit and a result matrix for 320/390/768/1440 CSS px, 200% zoom, keyboard/VoiceOver, touch, contrast, reduced motion, data failures, staging photo/API, and album-route regression. Mark each **PASS / FAIL / UNVERIFIED / N/A**, include observed evidence and defect severity (blocker/major/minor), and keep unrun checks as UNVERIFIED. Leave changes uncommitted for the controller's review; do not mark M4 complete here.

### Task 2: Browser-level responsive and accessibility repair loop

**Files:** Modify `custom/photography/photo-atlas.css` and/or `PhotoAtlas.jsx` **only if a failing observation requires it**; put a regression in the matching test file before a behavior change. Update the QA record and screenshots.

**Interfaces:** No new API/route. Test the rendered `/fotografia` with a stable fixture locally, or a staging preview once available. A Vite HTML fallback instead of Worker JSON is not valid album data; do not interpret it as the intended empty/error state.

- [ ] **Step 1: Capture layout at 320, 390, 768, and 1440 CSS px.** Record browser, OS, viewport, data source, screenshot, `document.documentElement.scrollWidth <= document.documentElement.clientWidth`, and whether intro, real/fixture photo, map controls, card, overflow list and footer are visible and readable. Use long title/description and four series for the worst-case pass; also inspect zero and one series. A screenshot alone is insufficient to prove no overflow.
- [ ] **Step 2: Repeat the 320 px and 768 px flows at 200% browser zoom.** Record the effective CSS viewport, whether all text can be read without clipping, whether selection/album CTA stays operable, and whether scrolling is only vertical. If the browser/tool cannot set 200% zoom, mark UNVERIFIED and leave the gate open.
- [ ] **Step 3: Traverse the whole flow with keyboard only.** Starting from the shared nav, use Tab/Shift+Tab/Enter/Space to reach `/fotografia`, select the second series, use its direct album link, return, use “Prossima serie”, select a fourth overflow item, and reach footer. Record focus order, visible focus ring, whether any sticky or clipped container obscures focus, and whether selection changes URL (it must not).
- [ ] **Step 4: Traverse the same flow with macOS VoiceOver enabled.** Confirm page heading, region and nav names, each selection button's pressed state, the panel heading, and the separate “Apri album” links. Confirm SVG chart paths are not announced. If VoiceOver cannot be run in the available environment, mark UNVERIFIED rather than passing based on DOM attributes.
- [ ] **Step 5: Check touch and visual states at 390 CSS px.** Measure each visible map selector, album link, panel CTA, next button, nav link and overflow control; target at least 44×44 CSS px hit area. Confirm a tap selects without opening the album, while the explicit album link navigates. Confirm active state uses more than color (`aria-pressed`, border/weight or label).
- [ ] **Step 6: Record calculated contrast ratios for the actual rendered pairings.** Include normal body/labels, large titles, links, inactive/active marker borders, focus ring against adjacent surfaces, and CTA text/background. Use computed colors and the WCAG contrast formula or a trusted browser checker; compare to 4.5:1 (normal text) and 3:1 (large text/meaningful UI). Do not infer a pass from color hex appearance.
- [ ] **Step 7: Emulate `prefers-reduced-motion: reduce`, then the default setting.** Confirm no important change or affordance relies on animation, and the selection/panel content is available in both modes. Record the actual CSS state; the presence of a media query alone is not a pass.
- [ ] **Step 8: For every FAIL, create a narrowly scoped reproduction and fix.** For behavior/semantics, add a failing Vitest case, verify RED, make the smallest component change, verify GREEN. For CSS-only defects, save before/after viewport evidence, change only relevant selectors, then repeat all four widths and 200% zoom. Do not turn M4 into an unrelated visual redesign.
- [ ] **Step 9: Run `npm test`, `npm run build`, `git diff --check` and the four browser widths again.** Update the QA matrix with exact evidence and residual limitations. Leave local QA repairs uncommitted for the controller's review, independently of the later staging check.

### Task 3: Staging integration and photographic regression gate

**Files:** Update `docs/qa/2026-09-30-personal-m4-photography.md` and screenshot evidence. No Cloudflare or production files by default.

**Interfaces:** Use the existing connected Worker's **staging version preview**, its separate `env.staging` R2 binding, and current `/api/site`, `/api/albums`, `/fotografia`, and `/<album-slug>` paths. `docs/staging.md` explains that staging is opt-in and does not mirror production.

- [ ] **Step 1: Record authorization and prerequisites before any external write.** Confirm the user has authorized pushing/publishing the M0–M3/M4 branch to the appropriate staging preview. Confirm the preview's exact Git commit/build identity, hostname, Access state, and staging R2 binding. If any is missing, stop the staging portion and leave it UNVERIFIED. Do not infer permission from this plan.
- [ ] **Step 2: Confirm representative staging content.** Require at least one staging album with one permitted real/test photo; ideally two albums to exercise selection. If the staging bucket is empty, request an approved image and upload method separately. Do not copy production R2 objects implicitly.
- [ ] **Step 3: Open the exact preview URL directly at `/fotografia` in a fresh browser session.** Confirm HTTP status, correct title/heading, shared nav/footer, and any Access challenge. In Network, confirm `/api/site` and `/api/albums` responses from the preview, no unexpected console errors, and that no local Vite HTML is being parsed as JSON.
- [ ] **Step 4: Verify the photograph is genuinely loaded.** Check the hero request succeeded, `img.complete === true` and `img.naturalWidth > 0`, inspect resolved host/response and CSP errors, and confirm it is an approved staging image. A visible `<img>` element or an HTTP 200 for HTML is not enough.
- [ ] **Step 5: Open one map album link and one panel CTA.** Both must lead to the existing album page with its expected real photo; verify browser Back and refresh/deep link. Check `/`, `/about`, a known album/gallery, and a missing path for regressions; do not broaden into a redesign of those pages.
- [ ] **Step 6: Repeat the key 320/390/768/1440 responsive, keyboard/focus, and 200% zoom checks on the staging preview, recording any differences from local fixtures.** Capture four final viewports and note screenshot source/commit. Re-run `npm test`, `npm run build`, and `git diff --check` on the **same** source commit being accepted.
- [ ] **Step 7: Close the report only if every blocker/major finding is resolved and all required staging evidence is PASS.** Record remaining minor findings with owners. Final status must be one of: `M4 PASS — local + staging`, `M4 LOCAL PASS — staging pending`, or `M4 FAIL — blocking defect`, with the exact commit. Do not describe a local-only pass as a deploy-ready photography release.

## Estimate and explicit dependency

Budget **9–15 working hours**: 1–2 h baseline/tests, 5–8 h responsive/accessibility inspection and focused fixes, 2–3 h staging and regression, plus ~1–2 h report/review. This refines the roadmap's 7–12 h based on the added VoiceOver, real-image, zoom and evidence requirements; it excludes Cloudflare waiting time, PR integration, and sourcing/uploading staging photos. If there are major defects, estimate the fixes separately after the audit rather than hiding them inside this range.

The order is deliberate: local QA can begin on the concept commit, but **M4 cannot be declared finished** until M0–M3/M4 is authorized for staging, the preview runs the reviewed commit, and staging contains representative photographic data. No production publication is implied. In this run, perform only read-only staging preflight unless the necessary push/deploy authorization is explicitly provided.
