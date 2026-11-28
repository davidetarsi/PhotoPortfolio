# R1 — Visual specification and review board Implementation Plan

> **For agentic workers:** use superpowers:executing-plans as the single implementer. Codex writes the plan and performs the final review; Davide requested one Luna 6 at a time, not additional review agents.

**Goal:** make the approved nautical/circuit concepts reviewable on desktop and mobile before changing the real site's design system.

**Architecture:** a standalone HTML/CSS/ESM review board under documentation, with local illustrative fixtures and no network requests. A written visual contract distinguishes approved decisions, current implementation and proposals awaiting Davide's approval. No application code refactor in R1.

**Tech Stack:** existing Vite development server, browser DOM, CSS/SVG, Vitest/jsdom. No additional packages.

**Spec:** `docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md`, sections 3–6; `docs/superpowers/plans/2026-09-30-personal-photography-concept-v2.md`. R1 produces the review artifacts; its visual approval gate remains pending until Davide approves them.

## Global Constraints

- Work only in `/private/tmp/photoportfolio-m3-YOnwQjJ7`, branch `codex/personal-r1-visual-spec`, based on reviewed R0 `5651f9b`. Primary checkout, sibling template and other worktrees are out of scope.
- No subagents, merge, push, deploy, secrets, Cloudflare calls, form submissions or real messages. No dependencies, product source/config/content changes, route renames or changes to the real Wrangler config.
- Software stays primary; Photography is independent; About includes contacts. Keep current `/fotografia` unchanged and explicitly retain the conflict with the previous English-slug requirement as an open decision.
- Existing Software index/details are light: show a proposed dark editorial alternative, not an approved theme migration. Proposed desktop Software composition, teaser placement and final SVG artwork remain decisions for Davide.
- Fixtures must be labelled demo, never inserted into `content/projects/` or claimed as published products/albums. Do not copy local JPG references into Git or fetch remote photos/fonts.
- Use `apply_patch` for edits. Keep scratch reports ignored; commit only deliberate deliverables. One final Codex review; fixes return to this same implementer.
- Each user-facing commentary repeats: “Da chiudere: bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging.” These gates stay open until Davide explicitly closes them.

## Review Focus

1. Demo/proposed layouts must not look like approved production state; written and visible labels identify the boundary.
2. At 320 CSS px or long titles, cards and CTA remain in normal usable flow; no body overflow or inaccessible clipped content.
3. Empty/loading/error/missing-cover and 1/4/8 entries are selectable examples, with no mock project navigation to real or fabricated URLs.
4. Selection, Next and panel use one state owner and semantic controls; keyboard access does not depend on map decoration, hover, drag or pin coordinates.
5. The preview stays outside the production build and makes no fetch/storage/notification calls, while preserving R0 and all open decisions.

## File ownership

- Create `docs/design/r1/visual-spec.md`: visual contract and approval checklist.
- Create `docs/design/r1/preview.html`: labelled review board with section/state/data controls and local CSS/module links.
- Create `docs/design/r1/preview.css`: isolated preview composition, proposed semantic colors, layout thresholds and reduced motion.
- Create `docs/design/r1/preview.js`: exported `mountReviewBoard(root)` returning `{ destroy() }`, rendering fixtures with DOM APIs and delegated controls.
- Create `docs/design/r1/fixtures.js`: explicitly illustrative data and named palette pairs for contrast checks. No production data imports.
- Create `docs/design/r1/preview.test.js`: render/state/selection/input/contrast/isolation tests.
- Modify only README, the current roadmap, this plan and `docs/security/r0-baseline.md` for links/status/open-gate tracking. Do not alter product CSS or Vite build entries.

### Task 1: deliver a locally testable visual contract and review board

**Interfaces:** `mountReviewBoard(root: HTMLElement): {destroy(): void}` owns section, scenario, count and selected index locally. Fixtures export `DEMO_PHOTOS`, `DEMO_PROJECTS`, `PALETTE_PAIRS`; the last array contains `{name, foreground, background, minimum}` with six-digit hex colors. The HTML includes `[data-review-root]`; the module auto-mounts only when that root exists. Both module import in tests and cleanup are safe.

- [x] **Step 1 — write the visual contract before markup.**

Read only the spec and relevant existing `custom/{photography,landing,software,navigation}` surfaces. References already inspected by Codex: `/Users/davide/Downloads/photo_2026-09-30_10-54-20.jpg` (latest Photography desktop/mobile), `/Users/davide/Downloads/photo_2026-09-29_20-40-42 (2).jpg` (Software mobile). They are local reference JPGs, not distributable SVG/photo assets. Record these paths and that the Software desktop board is a proposal, not a supplied reference.

Define: shared spacing 4/8/12/16/24/32/48 px; body 16px minimum, caption 12px minimum, line height 1.5; readable editorial measure 60–70ch; main controls at least 44×44 CSS px; visible ≥3px focus and non-color selection signal. Paper/nautical Photography, dark/circuit Software, functional sans/mono and editorial serif font stacks using local/system fallbacks only in this preview. Candidate final fonts Sora/Fraunces/IBM Plex Mono are proposals for later self-hosting, not bundled or loaded now.

Specify composition at 320/390, 768, 1024/1440 CSS px; these are acceptance viewports, not mandatory breakpoint counts. Propose content-driven scene thresholds at 44rem (single-column mobile to breathing-room scene) and 64rem (wide editorial layout). Low height, landscape, long content and zoom must fall back to document flow; never scale the full desktop screenshot or fix the CTA offscreen. Exactly define which scene content collapses to cards below each threshold.

Include current-vs-proposed dark Software details, photo teaser that does not hide the Software CTA, About/galleries using a restrained shared shell without a gallery rewrite, asset responsibilities (decoration vs real content), all states and one-owner selection. Include per-category visual/a11y checklist with evidence/status, platform-only features marked N/A; do not claim live WCAG certification or legal compliance. Keep final font/assets, Software desktop, themes/teaser/shell and route decision explicitly awaiting visual approval.

- [x] **Step 2 — write behavioral tests first, then run RED.**

Use the existing jsdom environment; test a root fixture via the exported mount function. Pin the selectors below so the board is testable without guessing interfaces:

```js
import { expect, test } from 'vitest';
import { mountReviewBoard } from './preview.js';
test('selection and next share panel state', () => {
  document.body.innerHTML = '<div data-review-root></div>';
  const root = document.querySelector('[data-review-root]');
  const board = mountReviewBoard(root);
  const buttons = root.querySelectorAll('[data-select-item]');
  buttons[1].click();
  expect(root.querySelector('[data-panel-title]').textContent)
    .toBe(buttons[1].dataset.title);
  expect(root.querySelectorAll('[data-select-item][aria-pressed="true"]')).toHaveLength(1);
  root.querySelector('[data-next-item]').click();
  expect(root.querySelectorAll('[data-select-item][aria-pressed="true"]')).toHaveLength(1);
  board.destroy();
});
```

Initial default: Photography/ready/4 entries. Add tests for `[data-section-control]` (photography/software), `[data-state-control]` (ready/empty/loading/error/missing-cover/long-title), `[data-count-control]` (1/4/8), selection reset after count/section changes, wraparound and Next disabled/absent for one item. Empty/loading/error have readable title/message and no project/album CTA; missing cover has an explicit text fallback. Long titles are fixture text, not truncation by JS. Demo CTA buttons show a local explanation with `[data-demo-notice]` and never navigate or submit a form. No fetch on mount/interactions; destroy removes event handling. Test the visible “Proposta R1 — dati demo” label, decorative SVG aria-hidden, and presence of testable labels for every interactive control.

Contrast tests compute sRGB luminance from each PALETTE_PAIRS entry, independently of DOM mocks: normal text ≥4.5, relevant focus/control colors ≥3. Assert CSS variables match the declared foreground/background hex values, so tests do not pass against an unrelated palette. Avoid claiming computed geometry from jsdom.

Run `npx vitest run docs/design/r1/preview.test.js`; record expected failure before implementation.

- [x] **Step 3 — implement the board and run GREEN.**

Build one review page with an always-visible proposal/demo banner and labelled native controls; render the two sections on selection. Photography: taped identity note, decorative coastline/contours/compass, maximum three illustrative polaroid controls on the chart, additional entries in a regular list, logbook selected-album panel and two demo actions. Software: terminal identity, readable project chips linked visually by decorative SVG tracks, technical selected-project panel, small Photography teaser; show a short editorial dark detail sample and the existing light alternative side-by-side/in-flow below. Treat these samples as proposals, not runtime product pages.

Create lightweight repo-native SVG illustration thumbnails labelled “Illustrazione demo”, not real photographs or product screenshots. System serif/mono/sans fallbacks; no external resources, inline scripts/styles, URL imports or HTML insertion using fixture text. Use textContent/createElement; ensure generated SVG is inert decoration. Selection uses aria-pressed plus shape/label, focus stays on the activated control, shared panel uses polite status for title changes without repeatedly announcing all body copy. No fake map coordinates presented as real GPS.

Keep CSS scoped to the board. No absolute placement of readable controls at mobile; at wider sizes a generous chart can compose polaroids/chips while selected panel, extra cards and CTA stay in normal flow. Bound decoration, not meaningful overflow. Use CSS variables for the preview palette/spacing (candidate R2 contract only); reduced-motion disables decorative transforms/transitions. README preview command: `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`, URL `http://127.0.0.1:5173/docs/design/r1/preview.html`. Standard Vite dev serves this board; do not add it to production inputs.

Re-run targeted tests. Keep implementation around three hundred JS lines or fewer; if substantially larger, report the reason instead of adding architecture.

- [x] **Step 4 — documentation, gates and verification.**

Link visual-spec, preview and this plan from README. Roadmap R1 state: “artefatti locali pronti; approvazione visiva pendente”; R0 live remains pending. Clarify outdated R0 analysis as historical preimplementation findings and link its current report rather than making the old eight vulnerabilities seem current. In `docs/security/r0-baseline.md` add a stable four-item OPEN checklist and Davide's instruction to repeat it in every user-facing message until he explicitly closes the items. No autonomous closure even after a canary.

Run focused tests, then full `npm test`, `npm run build`, `git diff --check`. Inspect `dist` to verify there is no R1 preview/fixtures module or page emitted. Check no modifications under `src/`, `custom/`, `theme/`, `config/`, `infra/`, real `wrangler.json`, product content or package files. Document browser review as pending for Codex unless you actually run it: jsdom is not responsive/zoom evidence.

- [x] **Step 5 — commit and report.**

Commit only deliberate R1/docs/test files on this feature branch. Do not track scratch reports. Report RED/GREEN, full test/build results, build isolation, changed files, commits and remaining visual approvals to `.superpowers/sdd/2026-10-01-personal-r1-visual-spec/task-1-report.md`; return only status, commit IDs and short summary. Codex performs final diff/browser review; no second agent. This phase prepares the visual approval, it does not declare R1 or the live release gates closed.

## Local delivery checkpoint — 2026-10-01

Luna implementation: `bd62982`. Final Codex review and verification recorded in [visual-spec](../../design/r1/visual-spec.md#revisione-finale-codex--2026-10-01). All implementation steps complete; visual approval and manual accessibility checks remain pending. No product changes, push or deployment. The four live release gates remain OPEN.
