# R3B Software circuit — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Composizione Software vicina al concept senza sacrificare accesso ai prodotti, responsive o stati reali.

**Architecture:** Il genitore SoftwareHome conserva la selezione per slug; ProjectChip rende controlli HTML, CircuitArtwork rende solo decorazioni. Pannello dopo tre chip e prima dell'overflow; teaser segue il percorso Software. Una preview dev usa il componente reale.

**Tech Stack:** React esistente, Vite, CSS Grid, SVG locali, Vitest/jsdom.

**Spec:** `docs/design/r3/software-spec.md` (leggere interamente).

## Global Constraints

- Conservare `SoftwareHome({ site = {}, projects = [], status = 'loading' })` e il mount esistente.
- Tutto il codice prodotto di R3B resta in `custom/landing/`; nessuna modifica a `src/`, `config/`, `infra/`, `content/`, navigazione, temi/primitive R2 o dipendenze.
- React + Vite + CSS + SVG locali; nessun Next.js, router SPA, store globale, font scaricato o allargamento CSP.
- Riusare token e primitive R2. Testo almeno 16px, didascalie almeno 12px, controlli principali almeno 44×44 CSS px, focus almeno 3px. Spaziatura 4/8/12/16/24/32/48px.
- Nessun progetto reale nuovo; fixture sintetici esclusivamente in `docs/design/r3b/`, esclusi da `dist`.
- `/fotografia` rimane invariata: decisione `/photography` aperta. About include contatti, nessuna Contacts separata.
- Nessun push, merge, deploy o accesso Cloudflare. Quattro gate live R0 ancora OPEN.

## Review Focus

1. Ottavo progetto e successiva rimozione: un'unica selezione coerente, pannello prima della lista e CTA corretta.
2. Titoli/nome/tecnologie senza spazi, portrait/bassa altezza: nessun overflow, overlap o focus tagliato.
3. Stati loading/error con props stale: nessun pannello o finta azione progetto.
4. Foto rotta e cambi URL A→B→A: fallback leggibile e possibilità di ritentare.
5. Nessun URL esterno o solo repository: dettagli interni, non CTA GitHub fittizia.

---

### Task 1: Composizione Software, fixture e QA locale

**Files:**
- Modify: `custom/landing/SoftwareHome.jsx`, `software-home.css`, `SoftwareHome.test.jsx`.
- Create: `custom/landing/ProjectChip.jsx`, `CircuitArtwork.jsx` (decorazione pura).
- Create: `docs/design/r3b/preview.html`, `preview.jsx`, `preview.css`, `preview.test.jsx`, `software-qa.md`.
- Modify: `README.md`, `docs/roadmaps/2026-10-01-sito-personale-design-system-qualita-release.md` (stato locale, nessun gate live chiuso).

**Interfaces:**
- Consumes: props SoftwareHome esistenti; `primaryProjectAction(project)`, ActionLink, EditorialPanel, SelectionButton, StatusMessage, token R2.
- Produces: `ProjectChip({project, selected, onSelect})` con `data-project-select` e classi chip-title/chip-tech conservate; `CircuitArtwork()` decorativo; SoftwareHome stessa firma/rotte.
- File nuovo solo se responsabilità distinta: vietati helper astratti/global store. Un eventuale piccolo componente foto può restare locale in SoftwareHome.

- [x] **Step 1 — RED comportamenti**

Estendere i test DOM attuali senza sostituirli con sole stringhe CSS. Riutilizzare helper render/act/createRoot. Aggiungere un helper rerender dove occorre.

```jsx
it('puts the selected panel before overflow and cycles all projects', async () => {
  const el = await render({ projects: longProjects }); // fixture locale di 8 progetti
  expect(el.querySelectorAll('.software-home__project-list [data-project-select]')).toHaveLength(3);
  expect(el.querySelectorAll('.software-home__more-projects [data-project-select]')).toHaveLength(5);
  const panel = el.querySelector('#home-project-panel');
  const more = el.querySelector('.software-home__more-projects');
  expect(panel.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await act(async () => el.querySelectorAll('[data-project-select]')[7].click());
  expect(panel.querySelector('h2').textContent).toBe(longProjects[7].title);
  await act(async () => el.querySelector('[data-project-next]').click());
  expect(panel.querySelector('h2').textContent).toBe(longProjects[0].title);
  expect([...el.querySelectorAll('[aria-pressed="true"]')]).toHaveLength(1);
});
```

Ulteriori casi espliciti: una voce senza Next; nessuna selezione per loading/error anche con projects stale; aria-controls/polite/SVG nascosti; no repository CTA; foto error→fallback e rerender nuova URL→immagine, poi vecchia URL→immagine ritentabile. Conservare già esistenti tests CTA priorità e slug che scompare.

- [x] **Step 2 — Eseguire RED**

`npx vitest run custom/landing/SoftwareHome.test.jsx`. Attesi fail per overflow group/Next/fallback assenti. Registrare comando/output rilevante nel report, non indebolire assertions.

- [x] **Step 3 — Implementare composizione e preview**

Estrarre ProjectChip (SelectionButton controllato, titolo/tecnologie reali, indicatore selezionato) e SVG originale CircuitArtwork. Nel genitore:

```jsx
const primaryProjects = projects.slice(0, 3);
const moreProjects = projects.slice(3);
const selectedProject = projects.find(p => p.slug === selectedSlug) ?? projects[0] ?? null;
const nextProject = () => {
  const current = projects.findIndex(p => p.slug === selectedProject?.slug);
  setSelectedSlug(projects[(current + 1) % projects.length]?.slug ?? null);
};
// ready + nonempty soltanto: primary chips → panel/azioni/Next → more chips.
// Next nativo, type=button, data-project-next, class personal-action
// personal-action--secondary; nessun aria-pressed su un'azione non toggle.
```

Identità terminale, piste dietro chip non dietro testi leggibili, confini tecnici. CSS segue spec: 44rem/64rem, portrait/height≤520 fallback, testo wrap, larghezze minmax(0,1fr), focus non clippato, pannello normale. Nessun menu-bussola fittizio. Fotografia fallback con stato per URL e reset sorgente (key nel genitore è sufficiente).

Preview distinta R3B, una sola SoftwareHome, mount nav reale via `docs/design/r2/preview-mount.js`; selettori nativi per conteggio/stato/testi/foto. Fixture SVG inline data URI solo dev; link sintetici `https://example.com/...`, non aprirli nei test browser. Notice `R3B local software fixture`. Aggiungere test fixture/cleanup e assenza dipendenze remote come nelle preview R2/R3A. Non cambiare preview R3A.

- [x] **Step 4 — GREEN e documentazione**

Eseguire focused landing+preview tests durante iterazioni, poi suite `npm test` e `npm run build` una sola volta finale; `git diff --check`. Verificare `dist` privo di notice/preview fixture. QA con evidenze RED/GREEN e checklist visual/a11y Pass/Fail/N/A, distinguendo test unit da browser non ancora svolto. README link spec/piano/QA/preview; roadmap R3B implementata in attesa review, non dichiarare completo da soli. Font, teaser finale e R0 restano aperti.

- [x] **Step 5 — Commit selettivo e report**

Commit solo files del task, mai scratch/altre modifiche. Report nella path fornita dal controller: output test, build, SHA, files, preflight di scope, dubbi. Restituire DONE/DONE_WITH_CONCERNS/BLOCKED/NEEDS_CONTEXT + SHA e riassunto corto. Niente altri subagenti.

## Review finale Codex

Codex verifica spec+qualità sul diff e browser locale ai 12 viewport della spec, Space/Enter/Next, stati/foto/URL e home vera vuota. Verifica indipendente suite+build finale e scope. Correzioni tornano allo stesso Luna6. Nessun push/merge/deploy; workspace riusato, nessuna cancellazione di artefatti.

**Decisioni ancora aperte:** artwork/font/desktop definitivi, teaser definitivo, `/fotografia` vs `/photography`, shell About/gallerie, contenuti R4, prove manuali R5 e release R6.

**Da chiudere:** bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging.

**Review finale:** implementazione e correzioni di un solo Luna6, poi Codex. Commit prodotto `23f29b2`, fix `fd1de92`. Suite indipendente816 pass/1skip, build117moduli e12viewport verificati. Dettaglio in [QA R3B](../../design/r3b/software-qa.md#review-finale-codex). Nessun blocco noto nel prodotto locale; un rilievo minore della shell fixture resta tracciato. Font/artwork finali, contenuti e verifiche manuali/live ancora aperti.
