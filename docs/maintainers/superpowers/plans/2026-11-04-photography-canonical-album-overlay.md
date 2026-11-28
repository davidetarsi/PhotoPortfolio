# Album fotografico — unica presentazione e URL proprio

> **For agentic workers:** One Luna6 implements this bounded plan; Codex reviews the combined diff and live preview. No nested/reviewer agents. Use TDD, minimal changes and actual exit/log verification.

**Goal:** Stesso album sovrapposto alla carta da mappa, catalogo, URL diretto e reload, senza pulsanti di navigazione album ridondanti.
**Architecture:** Riutilizzare `PhotoAtlas`/`AlbumOverlay` anche nell'esistente `album.html`, mantenendo le route Worker/Vite e i metadati album. Estendere la piccola gestione History già presente per adottare un ingresso diretto/ricaricato; nessun nuovo router/framework.
**Tech Stack:** React/Vite multipagina esistenti, History API, renderer/gallery e dialogo condivisi, Vitest, preview locale.
**Spec:** Richiesta/approvazione di Davide del4novembre e [G04/G08](../../roadmaps/2026-10-05-photography-f2-index.md). Questa decisione supera la seconda UI standalone, non la griglia o i controlli delle singole foto.

## Decisioni e confini

- Approvato: album completo sopra pagina oscurata, medesima UI dalla carta e dalla lista; nessuna bottom sheet breve. URL dell'album proprio, mantenuto anche su reload e link condiviso.
- Approvato: rimuovere “Apri pagina album” e “Album successivo”; chiusura con sola X. Restano il viewer fotografico e le sue frecce Precedente/Successiva.
- Scelta del coordinatore dopo delega «dimmi tu»: link senza contesto apre sulla mappa, non sul catalogo. È una cornice coerente e deterministica, non una nuova preferenza attribuita a Davide.
- Da navigazione esistente: pagina, scroll e opener sottostanti restano; non rimontare l'atlante aprendo/chiudendo. Su reload conservare un'origine fotografica valida già registrata (incluso scroll), altrimenti carta iniziale.
- Ingresso diretto o adottato dopo reload: X/Escape non devono usare un history.back cieco che esca dal sito. Tornare all'origine fotografica validata o /fotografia con replace; niente false entry ripetute a ogni reload. Back/Forward nel normale percorso in-app restano quelli esistenti.
- Non cambiare adesso slug/canonical, frame geografico, font, fotografie, Software/About, hosting, bucket o sicurezza. La mappa non è geolocalizzazione degli album.

## Global Constraints

- Worktree `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`, branch codex/personal-autonomous-prep-2026-10-05, base2347217 più commit piano. Nessun push/merge/deploy, SSH/VPS, installazione, browser download, dati reali o invio form.
- Riutilizzare root `album.html` come shell personale dell'atlante: stesso `/album.html` atteso da Worker e dev fallback. Non cambiare `serveAlbumPage`/header/status/cache/meta per risolvere un problema di presentazione.
- Campo esplicito nella root HTML dell'album distingue il boot cold dall'entry normale /fotografia. Parser slug con regola condivisa, mai HTML o codice derivato dal pathname; nessuna adozione su pagine Software/About/API.
- History è input non fidato: origine solo same-origin /fotografia (hash catalogo ammesso), coordinate finite valide; marker malformati/esterni/di altri usi non devono diventare redirect o distruggere state estraneo. Nessuna crescita di marker annidati a ogni reload.
- Modifica additiva del dialogo: X solo nell'album, area minima44×44, label “Chiudi album”, focus visibile e gestione Escape esistenti. Menu e altri dialoghi mantengono la chiusura testuale precedente.
- Conservare aspect-ratio/griglia1colonna mobile e2desktop, nomi/semantica pulsanti foto, loading/error/not-found/empty, abort/stale response, vincoli URL e teardown. Mai cancellare failure o alzare timeout per far passare QA.
- Un full unit e una build finali; solo covering prima. Log separati con stdout/stderr ed exit effettivo. Se exec restituisce session_id senza exit, attendere quella sessione: non rilanciare un test già partito.

## File map

Modificare: `album.html`; `custom/photography/entry.jsx` e test; `PhotoAtlas.jsx` e test pertinenti; `album/album-history.js`, `album/useAlbumNavigation.js` e rispettivi test; `album/AlbumOverlay.jsx`, test e CSS; `custom/ui/PersonalDialog.jsx`, test e CSS.
Adattare solo dove richiesto dal nuovo contratto: `scripts/qa/photography-overlays.js`, `scripts/qa/photography-dist-smoke.js`, `scripts/qa/public-pages-browser.js` e loro covering. Leggere i contratti Worker/meta e route fallback come regressioni; nessuna riscrittura di routing server.
Non modificare il vecchio `AlbumSheet` o altro codice storico non chiamato solo per pulizia. Eventuali piccoli helper privati restano nei moduli pertinenti; nessuna nuova infrastruttura.

## Review Focus

1. Stessa UI vera su link/reload e soft navigation, non redirect via /fotografia che perde l'URL album.
2. History origine/hash/scroll e state estraneo preservati; X diretto resta nel sito e reload non allunga lo stack.
3. URL sconosciuto/errori mostrano stato esplicito sopra carta, mai successo silenzioso o chiusura automatica durante loading.
4. X accessibile senza cambiare Menu; Enter/Space foto e Escape annidato invariati.
5. QA segue le nuove azioni richieste dall'utente senza eliminare copertura: stale A→B tramite chiusura/apertura dal catalogo, non tramite “Album successivo” rimosso.

## Task 1: Unificare UI, ingresso cold e cronologia

**Interfaces:** mantenere `createAlbumHistory`/`open`/`close` esistenti e la loro semantica in-app. Aggiungere un'adozione esplicita (`resume(slug)` o inizializzazione equivalente testabile) quando la shell album carica su /slug. `PhotoAtlas`/hook ricevono un `initialAlbumSlug` opzionale, defaultnull; il boot lo legge solo dal marker di `album.html`. L'adozione deve funzionare dopo dati pending/error, senza far passare unknown slug nel normale `open`.

- [x] Test-first per X album/assenza due azioni, default Menu invariato. Implementare una singola opzione icon-only nel dialogo con label obbligatoria, simbolo aria-hidden, hit-area/focus visibile; non cambiare le frecce del viewer. Rimuovere plumbing onNext solo se non più usato dal percorso corrente.
- [x] Test-first History: ingresso nuovo /slug senza marker, ingresso dopo reload con marker valida vecchia sessione, chiusura sicura verso carta/origine; ripetuti reload senza entry/namespace accumulation; stato esterno/primitive preservato, origine esterna respinta, Back/Forward in-app e click modificati ancora nativi.
- [x] Implementare l'adozione minima e l'eventuale scroll nel hook, non nel controller DOM-free. Il dialogo attende la risoluzione iniziale degli album per distinguere ready/not-found/error; slug unknown cold deve mostrare messaggio, non essere respinto silenziosamente dal catalogo vuoto durante boot. Focus alla chiusura deve essere visibile e coerente con carta/catalogo, niente salto involontario al catalogo su ingresso fresco.
- [x] Far usare ad `album.html` root/entry dell'atlante con marker cold esplicito, mantenendo head/template metadata e footer neutro; adattare `entry.jsx` e il mount PhotoAtlas senza duplicare renderer e fetch. Verificare titolo album aggiornato e ripristino coerente quando X chiude.
- [x] Aggiornare test entry/PhotoAtlas/overlay per boot pending, known/unknown/error/empty, X e assenza azioni. Non introdurre next-album invisibile o URL alternativi; conservare il flusso foto.
- [x] Adattare gli inspector attivi che cercano i pulsanti rimossi o #album-title standalone. Preservare test di stale manifest: aprire A, chiudere, scegliere B dal catalogo, rilasciare A e verificare che non sovrascriva B. Preservare ordine catalogo, deep-link, viewport, focus, rete/axe e controllo negativo del percorso Software. Non eliminare interi blocchi o check perché un controllo non esiste più.
- [x] Eseguire covering History/hook/entry/PhotoAtlas/dialog/overlay e route/meta Worker. Concludere con un `npm test` e un `npm run build` (atlas/content inclusi), log ed exit reali separati. Worker/CF runtime live non provato dalla build. Nessuna interazione UI fuori CUA; Codex esegue la review manuale della preview, non duplica la suite.
- [x] Self-review, commit solo intended, report nel workspace SDD con RED/GREEN, revisioni e limiti. Codex revisiona diff/risultati e prova IAB390/1440: mappa e catalogo, Invio/Spazio e viewer, X44px, reload con origine, fresh link senza marker, X verso carta, Back/Forward e URL; screenshot prima/dopo, viewport reset e tab lasciata disponibile.

## Completion

Completato e revisionato localmente il 2026-11-04. [Esiti e limiti](../../qa/2026-11-04-photography-canonical-album-overlay.md): 124 covering, 1877 test PASS/4 skip, build exit0 e verifica IAB390/1440. Nessun gate umano/live chiuso.

Lavoro chiuso solo dopo verifica del cold entry reale, non soltanto setState con URL finto. Nessuna promessa di Safari/VoiceOver/device veri o SEO di campo, nessun gate VPS chiuso. Se la modifica richiedesse un altro framework/router o nuove risorse, fermarsi con il limite concreto prima di ampliare lo scope.
