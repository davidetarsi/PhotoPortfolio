# R2 — Personal design system Implementation Plan

> **For agentic workers:** use superpowers:executing-plans as the single Luna 6 implementer. Davide explicitly requested plan → one Luna → final Codex review; no additional agents or intermediate approval round.

**Goal:** centralize the personal site's semantic themes and reusable controls without changing content, routing, upstream template or infrastructure.

**Architecture:** CSS-only custom theme entry feeds section-scoped semantic tokens and common controls. Small presentational React primitives consume these styles; existing page owners retain data, selection and error handling. Nautical/circuit scene artwork and layout remain local.

**Tech Stack:** existing React, Vite, CSS, Vitest/jsdom; no dependencies added.

**Spec:** `docs/design/r1/visual-spec.md`, approved by Davide on 2026-10-01 (“perfetto, mi piace, andiamo col solito approccio per r2”); roadmap sections 3 and R2. Approval covers the visual direction and proceeding with R2, not final SVG/fonts, route changes or release gates.

## Global Constraints

- Work only in `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-r2-design-system`, based on `4ee216c`. Preserve the dirty primary checkout and sibling template.
- No agents spawned by implementer; no merge, push, deploy, Cloudflare calls, real messages, secret inspection, package/lock/config/infra changes. Apply edits with apply_patch.
- Only personal `custom/` source, its tests and relevant docs, except the evidenced dev-theme loading correction below. No other changes under `src/`, `theme/`, `custom.example/` or production content. Use the already-supported optional `custom/theme.css` entry; do not modify vite.config.js.
- Software remains primary. Adopt its approved dark palette for home, index and detail, with readable editorial body; Photography stays paper-themed. About/gallery retain upstream styling; personal nav keeps its existing dark shell.
- Keep `/fotografia`, `/software`, `/software/:slug`, `/about` and album URLs unchanged. About includes contacts. English photography slug, photo custom domain and real project content remain separate pending decisions.
- Keep current production scene breakpoint/layout composition for R2. R1's 44rem/64rem are proposals for the later R3 composition, not a reason for a layout rewrite now.
- Final SVG, textures, font downloads/self-hosting and teaser placement are R3. Do not import the R1 prototype or its fixtures into production.
- Repeat in every user-facing message: “Da chiudere: bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging.” Do not close them autonomously.

## Review Focus

1. Scope and cascade: Software tokens must not change Photography, gallery, About, admin or generic template tokens; theme works before/after lazy slot CSS.
2. Semantics: actions remain links, selection remains buttons with aria-pressed/controls; disabled buttons cannot activate. No nested controls.
3. State: each page retains one selection owner; 1/8 entries, removed selection, empty/error/not-found and missing covers keep existing behavior and URLs.
4. Text and contrasts: shared foreground/background pairs stay legible on both themes; long headings, tags and code do not introduce horizontal page overflow.
5. Honest isolation: real index remains empty until R4; illustrative review data is docs-only and absent from dist; no weakened security/CSP or new network operations.

## Files and responsibilities

- Create `custom/theme.css`: imports tokens/themes/controls only, no body/:root overrides of upstream variables.
- Create `custom/design-system/{tokens,themes,controls}.css`: scoped scales, semantic themes, common control/status/panel styles.
- Create `custom/ui/ActionLink.jsx`, `SelectionButton.jsx`, `StatusMessage.jsx`, `EditorialPanel.jsx`, `primitives.test.jsx`.
- Create `custom/design-system/design-system.test.js`: source contract/contrast checks; browser is the actual cascade/geometry gate.
- Modify `custom/landing/SoftwareHome.jsx` and CSS; `custom/photography/PhotoAtlas.jsx` and CSS; `custom/software/{SoftwareIndex,SoftwareProject}.jsx` and CSS; `custom/navigation/personal-nav.css`. Extend their current component tests as needed.
- Create `docs/design/r2/{preview.html,preview.jsx,design-system.md}`: dev-only harness of real components with labelled fixtures; contract/migration/QA notes. README/roadmap/R1 spec get accurate links and approval status.

### Task 1: integrate scoped personal themes and reusable primitives

**Interfaces:**

```jsx
ActionLink({ href, variant = 'secondary', className = '', children, ...anchorProps })
SelectionButton({ selected = false, controls, onSelect, disabled = false, className = '', children, ...buttonProps })
StatusMessage({ title, children, role = 'status', className = '', ...containerProps })
EditorialPanel({ id, labelledBy, className = '', children, ...sectionProps })
```

They render respectively a native anchor, type=button, div (optional h2 title), section. Merge stable `personal-action`, `personal-selection`, `personal-status`, `personal-editorial` classes with old page classes; ActionLink adds `personal-action--primary|secondary|text`. All primitives forward native attributes. SelectionButton binds aria-pressed and aria-controls, owns no state and calls onSelect on click, honoring disabled. EditorialPanel does not announce its whole body as a live region. Preserve existing IDs, copy, heading structure and roles when integrating.

CSS roots: add `personal-theme` and `data-personal-theme="software"|"photography"` on each page's existing root, including SoftwareProject error/not-found roots. Scale declarations use `:where(.personal-theme, .personal-nav)`; themes use `:where([data-personal-theme="software"], .personal-nav)` and `:where([data-personal-theme="photography"])`. No upstream `--color-*`, `--font-*`, `--space-*` or global body changes. All semantic names start `--personal-`.

- [x] **Step 1 — tests first and RED.**

Use current React act/createRoot test conventions. Add behavioral tests for primitives:

```jsx
const el = await render(<SelectionButton selected controls="panel" onSelect={onSelect}>Long title</SelectionButton>);
const button = el.querySelector('button');
expect(button.type).toBe('button');
expect(button.getAttribute('aria-pressed')).toBe('true');
expect(button.getAttribute('aria-controls')).toBe('panel');
await act(async () => button.click());
expect(onSelect).toHaveBeenCalledTimes(1);
```

Also test disabled => zero calls, anchor href/target/rel forwarding and variants, text escaping (no HTML injection), StatusMessage title/body/alert vs status, EditorialPanel IDs/label association and no implicit live region. Add integration assertions for section data attributes, common primitive classes, unchanged links/roles and selected fallback after re-render; existing test helpers are preferred over new infrastructure. Cover eight entries, one entry, absent/failed cover, empty/error/not-found and very long text with existing fixtures extended only in tests.

For source/contrast test read CSS files using node:fs. Independently calculate sRGB luminance from actual declared semantic hex variables in each theme, then ratios >=4.5 for normal text/muted/link/primary text on their respective surfaces and >=3 for focus. Pin imports in custom/theme.css; assert forbidden global selectors/upstream variables are absent in these three new CSS files. Do not claim jsdom measures CSS cascade or geometry.

Run focused tests before implementation; record expected missing modules/failing contract as RED.

- [x] **Step 2 — scales/themes and thin primitives.**

Declare scale values 4/8/12/16/24/32/48px (`--personal-space-1/2/3/4/6/8/12`), target 44px, focus width 3px/offset 3px, motion 180ms, radii 4/8/16px, body 16px with line-height 1.5, caption >=12px; body/mono/editorial font stacks use currently named fonts plus local/system fallbacks (no downloads). Software heading uses mono; Photography uses editorial serif. Shared controls consume these variables.

Use approved R1 palette as the semantic source:

```css
:where([data-personal-theme="software"], .personal-nav) {
  --personal-bg: #111c24; --personal-surface: #1a2b35;
  --personal-text: #f3f6f4; --personal-muted: #d1dcdf;
  --personal-accent: #8bd9cb; --personal-focus: #8bd9cb;
  --personal-border: #829da0; --personal-on-accent: #111c24;
}
:where([data-personal-theme="photography"]) {
  --personal-bg: #f4f0e5; --personal-surface: #fffdf6;
  --personal-text: #253238; --personal-muted: #46565d;
  --personal-accent: #174e63; --personal-focus: #174e63;
  --personal-border: #7f9ca0; --personal-on-accent: #fffdf6;
}
```

Central controls include wrapping text, min-width:0, min-height/target, visible focus, selection border/inset signal beyond color, disabled cursor/style, native hover and reduced-motion override. No generic button/a selector outside a personal scope. A primary action has background accent + on-accent text, secondary surface + text, text variant underlined link. Page classes may add geometry/decorative styles but not re-declare functional control palette/size/focus. Reuse scalar tokens for recurring gaps/padding/radii; do not replace decorative geometry values blindly.

Implement four small primitives, preferably <=40 lines each, without generic polymorphic component, global store, hook extraction or wrappers that alter page landmarks.

- [x] **Step 3 — integrate existing production surfaces.**

SoftwareHome: root theme, ActionLink for intro/project links (not composite Photography teaser), SelectionButton for chips, EditorialPanel for selected project, StatusMessage for state. Keep feature selection/fallback and action priority untouched. Photography: root theme, SelectionButton for series, ActionLink for album/open/retry/home, EditorialPanel for logbook, StatusMessage for empty/error; Next remains a simple native button styled through the common action classes (no new Button component). Keep all albums and IDs, direct links and Next behavior. SoftwareIndex/Project: root theme in every branch, StatusMessage for index states, ActionLink for standalone actions/back/repository; keep the composite card link native. Do not change trusted sanitized bodyHtml handling or content fetching.

Migrate functional colors/fonts/focus/control rules in the four page CSS files and nav to semantic tokens. Remove the local --home/--atlas/--software functional palette definitions; either replace references or keep documented aliases referring ONLY to --personal variables, never duplicate hex values. Decorative map/circuit pigments/shadows/gradients may stay local (document this boundary). For dark Software fallback surfaces, blockquotes, table/code/pre and links use semantic colors; code/pre can scroll within their container, not widen the page. Ensure global upstream h1/h2/h3 colors/fonts are explicitly overridden within themed Software/Photography roots. Navigation uses the same shared tokens for dark shell/focus/target/spacing, retains its current mobile height behavior and no route changes. Gallery/About/footer stay upstream; no page-wide gallery recoloring.

Run focused tests, preserving existing assertions instead of relaxing/removing them.

- [x] **Step 4 — actual-component review harness and docs.**

Create docs-only HTML/JSX harness served by current Vite at `/docs/design/r2/preview.html`. Import base CSS and personal custom/theme.css, then render actual SoftwareHome, PhotoAtlas, SoftwareIndex and SoftwareProject side-by-side/in normal flow, labelled “R2 — dati demo, componenti reali, non pubblicati”. Use small locally declared synthetic fixtures (eight long-title entries, no images/remote URLs, one dummy sanitized case-study string including heading/link/code/pre). Include real personal nav if practical; never fabricate production content or links to live projects. No network/fetch/storage/form/notification calls from harness code. Test controls inside real components; no duplicate preview implementations. Static labels/layout may be inline JSX elements; no new utility abstraction needed. No Vite production input.

In `docs/design/r2/design-system.md` document token catalog/themes/import-order, which pages consume each primitive, how to change one token and verify all consumers, decorative exceptions, font/SVG/route pending boundaries and reproducible local QA. Link from README and roadmap. Record R1 approval date/scope while preserving historical review evidence and manual accessibility gaps; mark R2 implementation versus final review distinctly.

- [x] **Step 5 — verification, commit and report.**

Focused tests, one full `npm test`, `npm run build`, `git diff --check`. Confirm custom theme linked once on built public pages (including custom shells), never admin, and no R1/R2 demo/harness fixture emitted in dist. Confirm `src theme custom.example config infra package.json package-lock.json wrangler.json content` unchanged vs plan base. No new audit/infra commands necessary for this CSS/React refactor. If a test indicates actual product failure, fix only in assigned personal files or report upstream boundary; do not silence test.

Commit deliberate files only, keep scratch ignored. Full report at `.superpowers/sdd/2026-10-01-personal-r2-design-system/task-1-report.md`: RED/GREEN, command outputs, changed files/commits, exceptions, remaining checks. Return short status/commit/test summary. Codex final review covers scope/cascade, actual page+harness rendering at 320/390/768/1024/1440 and short landscape, keyboard selection, contrast and token propagation between independent themes. Browser/manual tests not performed by you must remain pending, not inferred from unit tests. Zoom/VoiceOver and live gates are not automatically closed.

## Evidence-driven correction — dev theme loader

Final browser review on `/about` and `/software` found two `data-custom-theme` links to `/assets/theme.css`, no personal CSS variables and transparent Software/nav backgrounds. The docs harness worked because it imported the theme directly; production build checks alone did not exercise dev HTML transforms. `src/utils/customTheme.js` runs the build-only `finalize-custom-theme-link` transform during serve, replacing the valid dev theme path and inserting a duplicate. This preexisting generic defect became blocking when R2 introduced the actual theme entry.

Permit only `src/utils/customTheme.js` and `src/utils/customTheme.test.js` as an explicit source exception. Make finalization build-only (e.g. `apply: 'build'` on that plugin), preserve the existing dev link and admin/no-theme isolation. First add a failing real Vite dev transform regression (use existing fixture/temp-root cleanup and a middleware-mode createServer, no listening port), asserting exactly one link to `/custom/theme.css` on public/custom pages, no `/assets/theme.css`, no theme on admin and no-theme fixtures. Then minimal fix, targeted integration tests and build. The controller runs final full suite and browser QA. No changes to packages, theme appearance, other source helpers or the upstream repository. The unchanged-path check must allow only these two named src files and account for them explicitly in the final report.

## Completion — 2026-10-01

All five steps completed by one Luna 6 implementer, with final Codex review and corrections returned to the same agent. Final product commit `bf717dc`; independent full suite 97 files / 794 passed / 1 skipped, build 113 modules, six measured browser viewports and keyboard selection pass. Exact scope exception above verified; public/admin theme isolation and docs-only fixture exclusion verified. See [durable review and pending gates](../../design/r2/design-system.md#review-finale-codex--2026-10-01). Branch `codex/personal-r2-design-system` stays local; no merge/push/deploy. Next implementation phase is R3, not started here.
