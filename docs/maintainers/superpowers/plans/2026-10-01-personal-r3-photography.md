# R3A — Responsive photography atlas Implementation Plan

> **For agentic workers:** one Luna 6 implementer uses superpowers:executing-plans, TDD and self-review. Codex performs final spec/quality/browser review; no additional agents. Davide explicitly requested this execution method and proceeding, without another approval round.

**Goal:** implement the photographic half of R3, with original nautical SVG, responsive real album prints and logbook near the selection.

**Architecture:** preserve PhotoAtlas's slug selection and interfaces; extract decorative AtlasArtwork and presentational AlbumPrint. CSS Grid keeps content in flow and responsive, isolated under the existing Photography theme. A docs-only harness exercises actual components with synthetic local illustration data; no new dependencies.

**Tech Stack:** existing React19/Vite8/CSS/SVG/Vitest/jsdom.

**Spec:** `docs/design/r3/photography-spec.md` (read completely). R1 direction and R2 token contracts are inherited; neither R3B nor final font/artwork approval is part of this task.

## Global Constraints

- Only `custom/photography/`, `docs/design/r3/`, README and roadmap/this plan may change. No `src/`, `theme/`, Software, R2 tokens/primitives, config/content/infra/packages or route changes.
- Base <44rem: single column; ≥44rem: two columns; ≥64rem landscape height>520px: three staggered columns. Portrait or height≤520px falls back to one column. Semantic content always grows in normal flow; absolute positioning only decorative.
- Functional colors/spacing/focus reuse R2, touch controls≥44×44px, body≥16px, captions≥12px; no text truncation or clipping mask hiding overflow.
- Decorative original SVG aria-hidden=true focusable=false, no events, coordinates-as-data or foreignObject. No copying supplied JPG or external fonts/assets; no fake projects/albums in production.
- Keep `PhotoAtlas({site,cards,albumsError})`, all current URLs/IDs/classes used by tests, selection by slug, native separate direct album links, wrap Next, no Next for one item, no panel for empty/error.
- Logbook before additional-series list. Handle broken hero/cover/preview with text or omitted hero and reset failures on changed URL/slug. No extra network/storage/form/notification calls.
- No push/merge/deploy/security gate closure. Keep four live gates and R3B/font/final artwork/manual accessibility pending.

## Review Focus

1. Long names/bio/title/description and unbroken words: content grows, no overlapping prints or CTA, focus not clipped.
2. One/three/eight albums and disappearing selected slug: all links valid, one selection, Next wraps all entries, panel precedes overflow list.
3. Missing AND failed images, then changed props: explicit fallback and fresh attempts, not a permanently poisoned component.
4. Threshold edges and short landscape/large portrait: real browser grid count and geometry, not source CSS assertions alone.
5. Decoration/theme/build isolation: SVG not an interactive/accessibility duplicate, no demo or external content emitted into production, Software/About unaffected.

---

### Task 1: Nautical artwork and responsive real album composition

**Files:**
- Create `custom/photography/AtlasArtwork.jsx` (decorative vector only), `AlbumPrint.jsx` (native selector + direct link), corresponding tests if helpful.
- Modify `custom/photography/PhotoAtlas.jsx`, `photo-atlas.css`, `PhotoAtlas.test.jsx`.
- Create `docs/design/r3/preview.html`, `preview.jsx`, `preview.css`, `preview.test.jsx`, `photography-qa.md`; spec already present.
- Modify README and `docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md` with links and truthful R3A/R3B status only.

**Interfaces:**
- Consumes existing `SelectionButton({selected,controls,onSelect,...})`, `ActionLink`, `EditorialPanel`, `StatusMessage` and `--personal-*` tokens.
- Produces `AtlasArtwork()` → decorative SVG/optional decorative wrapper; `AlbumPrint({card,selected,onSelect})` → article with existing marker/card/select/album classes. Image failure state is local visual state, not selected album state.
- PhotoAtlas props/card/site shapes unchanged: card `{slug,title,description,coverUrl}` and site `{name,bio,heroUrl}`. Only card.title must label selection; duplicate descriptive alt text may remain if existing contract requires it.

- [x] **Step 1 — add failing behavior tests and run RED.**

Extend existing real-root tests, not mock snapshots. Pin at least these cases (use existing renderWithRoot/render/act helpers):

```jsx
it('puts the logbook before additional series', async () => {
  const eight = Array.from({length:8}, (_,i)=>({...cards[0],slug:`series-${i}`,title:`Serie ${i}`}));
  const el = await render({cards:eight});
  const panel = el.querySelector('#photo-atlas-series-panel');
  const more = el.querySelector('.photo-atlas__more');
  expect(Boolean(panel.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  await act(async()=>el.querySelectorAll('.photo-atlas__select')[7].click());
  expect(el.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-7');
  await act(async()=>el.querySelector('.photo-atlas__next').click());
  expect(el.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-0');
});
it('replaces a failed cover then retries a changed URL', async () => {
  const {el,root}=await renderWithRoot({cards:[cards[0]]});
  await act(async()=>el.querySelector('.photo-atlas__card img').dispatchEvent(new Event('error')));
  expect(el.querySelector('.photo-atlas__card img')).toBeNull();
  expect(el.querySelector('.photo-atlas__card').textContent).toContain('Copertina non disponibile');
  await act(async()=>root.render(<PhotoAtlas site={site} cards={[{...cards[0],coverUrl:'/new.webp'}]} albumsError={null}/>));
  expect(el.querySelector('.photo-atlas__card img').getAttribute('src')).toBe('/new.webp');
});
```

Add analogous hero and selected preview image error+URL reset tests; decorative SVG has a coast, contour, route and compass representation, `aria-hidden`/focusable false and no interactive descendants. No fake identity/GPS text, no duplicate panels. Existing zero/one/eight/disappearing-selection tests must continue passing. Add CSS structure tests for in-flow routes/prints and media rules only as guards; report geometry as browser-pending, never inferred from CSS.

Run `npx vitest run custom/photography/PhotoAtlas.test.jsx` and record relevant RED output before product edits. Tests importing a new component may fail initially: record that explicitly rather than fabricating RED.

- [x] **Step 2 — implement vector and thin presentational print.**

AtlasArtwork reconstructs original layered sea/coast bottom-left, contour paths, dashed itinerary, pin shapes and compass rose based on spec/reference. It owns no album state. Use a local viewBox, `preserveAspectRatio` chosen to preserve shape (not stretch compass), vector-effect on paths if useful. Use CSS classes and scoped colors; do not hardcode functional text in SVG. Keep element IDs out unless unique per instance. Compass may be separate decorative SVG positioned at chart corner.

Extract current albumCard markup into AlbumPrint, preserving two native controls. Minimal image error idiom, no effects/global error registry:

```jsx
const [failedUrl,setFailedUrl]=useState(null);
const visibleUrl=card.coverUrl && card.coverUrl!==failedUrl ? card.coverUrl : null;
// img onError={()=>setFailedUrl(card.coverUrl)}, fallback otherwise.
// If the parent reuses component for another slug, key by slug or reset the local visual state.
```

Ensure a failed old URL does not suppress a new URL or another album. For selected preview use an image-owning subcomponent keyed by slug+URL if cleaner; do not make PhotoAtlas return early based on an image failure. No imperative DOM manipulation or injecting HTML for artwork.

- [x] **Step 3 — integrate and rewrite local layout CSS.**

PhotoAtlas stays state owner. Header/optional hero first; visibleCards first three as AlbumPrint; logbook before remainingCards; empty/error unchanged. Use layout classnames as needed but preserve existing test contracts. Decorative note tape and scale border are pseudoelements or SVG, never focusable. Removing absolute-content positioning is mandatory.

CSS model (implement complete scoped rules with real typography/image/focus, not just this outline):

```css
.photo-atlas__chart { position:relative; isolation:isolate; padding:var(--personal-space-6); }
.photo-atlas__routes { position:relative; display:grid; grid-template-columns:minmax(0,1fr); gap:var(--personal-space-6); }
.photo-atlas__routes .photo-atlas__marker { position:relative; width:100%; min-width:0; }
@media (min-width:44rem) { .photo-atlas__routes { grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media (min-width:64rem) and (orientation:landscape) and (min-height:521px) {
  .photo-atlas__routes { grid-template-columns:repeat(3,minmax(0,1fr)); align-items:start; }
  /* stagger via margins/alignments, never fixed top/left content coordinates */
}
@media (orientation:portrait), (max-height:520px) {
  .photo-atlas__routes { grid-template-columns:minmax(0,1fr); }
}
@media (prefers-reduced-motion:reduce) {
  /* remove decorative print/tape rotations, hover movement, animations and transitions */
}
```

Reserve decoration-only space so compass cannot obscure controls. Keep frame clipping off interactive content, transform bounded/disabled in compact modes, focus outline visible. Panel image/copy/actions stack below44rem, sensible columns above; with missing preview it must not retain an empty image column. Remaining series in responsive grid with a one-column320px mode. Long text breaks naturally; contrast functional content against uniform semantic surfaces. No viewport-bound fixed CTA or internal scrollbox containing the whole scene.

Run focused Photography + R2 design-system/primitives tests until GREEN, keep existing tests instead of weakening them.

- [x] **Step 4 — dedicated actual-component harness and docs.**

`docs/design/r3/preview.html` dev-only, one root plus separate nav mount (reuse R2 mount helper if appropriate, no modification). Import base/theme/current PhotoAtlas/nav. Add labelled native selectors for0/1/3/8 album count, normal/long/missing/broken cover and error status; keep fixture controls in harness only. Render ONE real PhotoAtlas instance to avoid duplicate IDs. Synthetic illustrations may be SVG data URLs constructed only in docs code; no source photos or remote assets. Broken-image mode uses an intentionally invalid local data URL. Site fixture clearly says demo; no real location/GPS or fake production metadata. All preview links stay synthetic/local and no submissions/fetch/storage.

Test fixture builders/mount or controls using existing test conventions. Demo fixture string must be unique to docs (e.g. `R3A local atlas fixture`) for build exclusion check. No Vite input or product code feature flag added for demo.

Document `photography-qa.md`: breakpoint matrix/owner/asset behavior, concept correspondences/deviations, test outputs, completed vs browser-pending checks, R3B/font/final SVG/manual gates still open. Link spec/plan/harness from README and roadmap without erasing historical R1/R2 evidence. Leave Codex final browser verdict pending for controller.

- [x] **Step 5 — verify once, commit and report.**

Run focused tests during iteration, then ONE full `npm test`, `npm run build`, `git diff --check`. Verify unchanged paths versus task BASE and docs fixture absent from dist. No new npm install/audit/Terraform/canary needed. Commit only deliberate task files, no scratch or reference JPG. Record RED/GREEN, commands/outputs, scope, commit SHAs, questions in report file. Reply <15 lines with status/commits/test summary/concerns.

Controller final review: source/diff + actual dev `/fotografia` and harness, at320/390/768/1024/1440,703/704/705 and1023/1025 edges,844×390 and1024×1366 portrait. Inspect measured viewport/body overflow, card/heading/control bounds and intersections, panel before more, targets/focus, selection/Next and broken-image reset. Keep final browser evidence and limitation in durable QA doc; no claim zoom/VoiceOver or full staging security passed. Finish on local branch only.

## Completion — 2026-10-02

Single Luna6 implementer, product commit `820d45f`; Codex final spec and quality review with consolidated corrections to the same agent. Final independent suite:99 files/805 passed/1 skipped, build115 modules, diff/scope/demo exclusion checks pass. Twelve measured browser viewports and real `/fotografia`320/1440 pass locally. See [review evidence and limitations](../../design/r3/photography-qa.md#review-finale-codex). No blocking findings remaining within R3A; R3B/final artwork/fonts/manual a11y/live gates remain open. Branch stays local, no push/merge/deploy.
