# Fotografia — primo batch mirato

> **For agentic workers:** One Luna6 implements; Codex reviews diff and live preview. No nested agents, no additional reviewer. Follow TDD and verification-before-completion.

**Goal:** Rendere esplicita l'azione delle miniature e separare i comandi dalle foto, senza ridisegnare la sezione.
**Architecture:** Correzione additiva nel renderer condiviso della griglia, più una spaziatura locale nell'overlay. Nessuna nuova libreria o astrazione.
**Tech Stack:** Vite/React esistenti, renderer DOM PhotoGrid, CSS e Vitest.
**Spec:** [Riscontri attuali](../../qa/2026-11-04-photography-first-review.md) e decisioni G03/G04/G05/G08 nella [Fase2](../../roadmaps/2026-10-05-photography-f2-index.md). User ha autorizzato ripresa Fotografia→Software→About/galleria, piano breve→Luna→Codex.

## Global Constraints

- Worktree personal-autonomous-prep/PhotoPortfolio, branch codex/personal-autonomous-prep-2026-10-05, baseee72b47; preservare modifiche estranee. Root scrive/revisiona, Luna implementa/esegue test.
- Solo locale; niente VPS/Cloudflare/dati reali, invii, installazioni, dipendenze, push/merge/deploy, nuove fonti geografiche o cleanup di vecchie prove. Preview demo attiva a127.0.0.1:54858; lasciarla attiva.
- Preservare API renderGrid, ordine/aspect-ratio/griglia1colonna mobile e2desktop, callback, gestione load/error e sicurezza textContent. Niente innerHTML da nomi foto, nessuna nuova azione o stato.
- Nessuna modifica a mappa, frame/coordinate, card/cartiglio/menu, copy editoriale, URL/canonical, header o shell standalone. La correzione semantica condivisa raggiunge anche album standalone e admin senza ridisegno.
- No timeout/soglie indeboliti, skip nuovi o test falsamente verdi. Un full test finale basta; non ripetere tutta la matrice browser.

## Review Focus

1. Thumbnail esposta come pulsante con nome e dialogo, non solo figura focusabile.
2. Click/Enter/Spazio chiamano una volta il callback con indice e stesso opener; altri tasti non attivano nulla.
3. Nomi foto con markup restano testo non eseguibile; immagini/caption e comportamento di errore invariati.
4. Spazio visibile tra azioni e griglia desktop/mobile; nessuna contaminazione CSS della pagina autonoma.
5. Chiusura viewer/album ripristina livello, URL e focus; prova browser senza certificare VoiceOver o device reali.

## Task 1: Semantica e spaziatura, senza redesign

**Files:** Modify `src/components/PhotoGrid.js`, `src/components/PhotoGrid.test.js`, `custom/photography/album/album-overlay.css`. Read `src/core/default-slots.js`, `src/admin/preview.js`, `custom/photography/album/AlbumOverlay.jsx` and existing tests as callers; no edits there unless concrete regression reviewed.
**Interfaces:** `renderGrid(container, photos, onPhotoClick)` unchanged. Each existing figure receives `role="button"`, `aria-haspopup="dialog"`, `aria-label="Apri foto ${photo.name}"`; keep tabIndex0 and current handlers. `.album-overlay__actions` keeps its top margin and gets bottom `var(--personal-space-4)` (16px token).

- [x] Read callers/tests; add failing semantic assertions, keyboard activation/nonactivation and a markup-name safety regression before renderer edit. Use literal expected accessible names and real DOM, not source grep.
- [x] Run focused PhotoGrid tests and retain RED output in a unique log. Implement the minimal attributes, no key-handler rewrite or new focus code.
- [x] Add bottom space to the existing actions CSS, preserving top margin and wrapping; no new component or stylesheet.
- [x] Run focused `PhotoGrid.test.js`, `src/admin/preview.test.js` and `custom/photography/album/AlbumOverlay.test.jsx`. Then one normal `npm test` with stdout/stderr and actual exit captured in unique logs. No installs/build/browser runtime download.
- [x] Self-review and commit only intended three files after checks. Write task-1-report.md in this plan's SDD workspace: commands/exits/counts, exact diff/commit, concerns. No other agent.
- [x] Codex reads diff/results without repeating unit tests; checks preview390×844 and1440×900 through the browser: photo is a named button; Enter opens viewer, Escape returns through both levels; action→grid gap at least12px, no horizontal overflow; standalone still works. Save separate final screenshots, reset viewport override and leave map tab available.
- [x] Codex updates this plan/review to actual outcomes. Real Safari/VoiceOver/zoom200%, photo content, standalone theme, and VPS suite gates remain open.

## Completion

**Checkpoint:** codice698534b implementato da Luna e revisionato da Codex;
39test mirati e full1862PASS/4skip. IAB390/1440 conferma role/nome/dialogo,
gap16px, Invio/Spazio, Escape e standalone. [Esito e limiti](../../qa/2026-11-04-photography-first-review.md).
Rerun unit completo evitabile dichiarato; nessuna ripetizione CLI da Codex.
Resta un'osservazione mista clic/Escape del menu da isolare, non fixata per ipotesi.

Accepted only with real role/interaction and spacing evidence, plus covering tests. This is a small polish batch, not final acceptance of the photography design or the whole QA platform. No new roadmap or infrastructure prerequisite for these local changes.
