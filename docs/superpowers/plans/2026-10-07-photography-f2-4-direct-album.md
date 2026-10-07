# F2.4 — Album completo sovrapposto e navigazione canonica — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans per l'implementatore, superpowers:subagent-driven-development per il coordinatore. Steps use checkbox syntax. Un solo Luna 6 per l'intero piano, poi review Codex; nessun agente aggiuntivo.

**Goal:** aprire direttamente la galleria dalla stampa o dal catalogo, con URL condivisibile e ritorno coerente alla carta.
**Architecture:** riuso della griglia e del resolver album del template tramite API additive; bridge DOM→React con cleanup, controller history locale alla fotografia. Un dialogo nativo ospita album e visualizzatore foto, senza overlay concorrenti.
**Tech Stack:** React, History API, API/slot/grid/lightbox esistenti, CSS e Vitest; nessun router SPA o libreria galleria aggiunta.
**Spec:** [Fase 2 aggiornata](../specs/2026-10-05-photography-geography-phase-2-design.md), §§6–8.
**Stato:** IMPLEMENTATO / review Codex APPROVED 2026-10-07, checkpoint `4cbc043`. Suite1045 pass/3 skip, build e Chrome dev server verdi; Codex ripete93 test e verifica diff/contratti/stato history. Bundle e QA complessiva restano F2.5. Sostituisce integralmente il [vecchio confronto sheet/side](2026-10-05-photography-f2-4-desktop-interaction.md).

## Global Constraints

- Click album diretto, nessuna scheda breve obbligatoria; desktop margini sopra carta oscurata, mobile quasi fullscreen.
- Conservare PhotoGrid/CSS multicolumn:1 colonna sotto640px,2 da640px; ordine/proporzioni/lazy loading senza crop.
- URL `/${slug}` invariati, apertura in nuova scheda/link diretto/reload funzionano standalone.
- Nessun import custom/ da interni src/: accesso via /src/api/index.js, estensioni additive documentate.
- Le sole modifiche core ammesse sono API additive, extraction del montaggio album e container lightbox opzionale; nessun redesign del template/router/schema/Worker.
- Un solo dialogo nativo attivo; foto visualizzabile sopra galleria nello stesso top-layer.
- Focus/scroll/Escape rispettano il livello corrente; Back chiude l'album e l'eventuale foto riportando alla carta. Nessuna entry history separata per la foto. Niente push/merge/deploy/storage o dati personali.
- Nessuna geometria/locazione dell'album, nessun cambio breakpoint o griglia per l'effetto carta.

## Review Focus

1. Manifest lento e cambio A→B: risposta A tardiva non sovrascrive B o rimonta DOM dopo cleanup.
2. Album sconosciuto/vuoto/errore/no URL foto: stati espliciti, retry locale, Chiudi e link canonico sempre disponibili.
3. Lightbox fuori dal dialogo: sarebbe inert e invisibile sotto il top-layer; vietato append solo body nell'overlay.
4. Chiudi/Next/Back/Forward: nessun back di una pagina estranea, stack non cresce ad ogni Next.
5. Reload/link modificato/trigger rimosso: standalone valido e ripristino focus senza salto a elemento staccato.

### Task 1 — Riuso core della galleria e lightbox contenibile

**Files:** Create `src/components/AlbumGallery.js`, `AlbumGallery.test.js`; Modify `src/pages/album.js`, `album.test.js`, `src/components/Lightbox.js`, `Lightbox.test.js`, `src/core/default-slots.js`, `src/api/index.js`, `index.test.js`, `docs/slots.md`, `docs/upgrading.md`.
**Interfaces:**
- Esportare `resolveAlbumPage` esistente e `mountAlbumGallery` da src/api; resolver `photos|empty|not_found|error` invariato.
- `mountAlbumGallery(container,{photos,texts,signal,lightboxContainer,onViewerChange,onPhotoOpen,onPhotoClose}) → Promise<{destroy(),closeViewer()}>`.
- Usa slot photoGrid.mount/lightbox.create; può ricevere zero photos ma non apre indice invalido.
- `createLightbox(photos,{onClose,container=document.body}={})`: parametro opzionale per append al container, compatibilità standalone invariata; default slot inoltra container/onClose.
- Adapter onViewerChange(true) dopo open, false dopo close; destroy idempotente, nessun callback di stato a consumer già distrutto.
Non introdurre nuove dipendenze React in src/ o cambiare SLOT_CONTRACTS.

- [ ] **RED:** test container opzionale, cleanup e compatibilità default, schema export API pinned aggiornato con sole nuove esportazioni.

```js
import { expect, it } from 'vitest';
import { createLightbox } from './Lightbox.js';
it('monta nel contenitore del dialogo invece che sotto il top-layer', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const viewer = createLightbox([{name:'Demo',fullUrl:'/demo.webp'}],{container:host});
  viewer.open(0);
  expect(host.querySelector('.lightbox--open')).not.toBeNull();
  viewer.close();
  viewer.destroy();
  expect(host.querySelector('.lightbox')).toBeNull();
  host.remove();
});
```

Adapter test: slot ritardato/abort prima o durante mount, destroy dopo mount,
slot rejected/cleanup parziale, indice out-of-range; pagina standalone conserva
skeleton/stati/photo:open/close e lifecycle owner.
- [ ] **Verificare RED:** `npx vitest run src/components/AlbumGallery.test.js src/components/Lightbox.test.js src/pages/album.test.js src/api/index.test.js`.
- [ ] **Implementare adapter:** import dinamico del registro slot dentro mount,
non import statico via API che crei un ciclo. Risolvere slot, creare viewer nel
container e montare grid; se grid fallisce distruggere viewer prima di rilanciare.
Controllare signal.aborted dopo ogni await e usare listener abort per pulire
subito i mount parziali; rigettare con AbortError, non un errore utente.
destroy() distrugge grid/viewer una sola volta e rimuove il listener. Callback:

```js
onPhotoClick(index,triggerEl) {
  if (!Number.isInteger(index) || index<0 || index>=photos.length) return;
  viewer.open(index,triggerEl);
  onViewerChange?.(true);
  onPhotoOpen?.(index,photos[index]);
}
```

Lightbox Escape quando aperto previene azione nativa e propagazione che chiuderebbe
anche l'album; comportamento tastiera standalone resta equivalente. Chiudi/arrow/swipe
e ritorno al trigger conservati. Container opzionale non cambia gli altri consumer.
Pagina album usa mountAlbumGallery e owner.track al posto di duplicare slot mounting;
owner.track registra subito un handle che abortisce il relativo AbortController,
senza attendere la promise del mount per poter pulire gli import ritardati.
Gli eventi photo:open/close sono emessi una sola volta nel mount condiviso,
oltre agli eventuali callback del consumer; eliminare le emissioni duplicate
della pagina album. Testare gli eventi sia standalone sia nel bridge personale.
stati/resolver/data source invariati. Includere note additive in docs/slots/upgrading.
- [ ] **GREEN/checkpoint:** suite mirata/core regressione e build; commit `refactor: share album gallery mounting with contained lightbox`.

### Task 2 — Stato asincrono e superficie carta

**Files:** Create `custom/photography/album/useAlbumContent.js`, `useAlbumContent.test.jsx`, `AlbumGalleryBridge.jsx`, `AlbumGalleryBridge.test.jsx`, `AlbumOverlay.jsx`, `AlbumOverlay.test.jsx`, `album-overlay.css`; Modify `custom/ui/PersonalDialog.jsx`, `PersonalDialog.test.jsx`, `custom/photography/entry.jsx`, `entry.test.jsx`.
**Interfaces:**
- `useAlbumContent({slug,albumSource,r2PublicUrl,loadManifest=fetchManifest}) → {status,album,photos,error,retry}`.
- albumSource è risultato normalizzato `{ok:true,data:albums}|{ok:false,error}`, non cards convertite in un finto manifesto.
- status `loading|ready|empty|not_found|error|no_image_url`; React unione esplicita, non booleani incoerenti.
- Hook chiama API resolveAlbumPage + photosFromManifest; generation token ignora completamenti obsoleti, retry locale incrementa generation.
- `AlbumGalleryBridge({photos,onViewerChange,viewerRef})` monta API mountAlbumGallery in ref grid, viewerContainer fratello del grid; cleanup async sicuro. Su errore di mount reale mostra messaggio e retry del bridge, senza far sparire Chiudi/link album.
- `AlbumOverlay({slug,albumSource,r2PublicUrl,loadManifest,onClose,onNext,returnFocusTo,fallbackFocusRef})` usa PersonalDialog `id="photo-atlas-album"`.
- PersonalDialog opzioni additive `viewerActive=false,onEscape`: header inert/aria-hidden durante viewer, cancel/backdrop invoca onEscape se presente, altrimenti onClose. Stato e callback in ref, nessun remount per Next.

- [ ] **RED:** con promise differite A/B, risolvere B prima di A e verificare B rimane; unmount prima di resolve non monta grid. Test tutti gli stati con manifest vuoto/404/NETWORK/MALFORMED e URL vuota.

```js
const albumSource = {ok:true,data:[{slug:'qa-a',title:'Album A',description:'',coverName:null}]};
const emptyResult = {ok:true,data:[]};
expect(resolveAlbumPage('qa-a',albumSource,emptyResult).kind).toBe('empty');
expect(resolveAlbumPage('unknown',albumSource,emptyResult).kind).toBe('not_found');
```

Nel test hook usare act/createRoot/deferred della suite esistente; ogni stato espone titolo/link/Chiudi, error offre Retry senza reload dell'intera home. Bridge test verifica cleanup di mount ritardato e StrictMode.
- [ ] **Verificare RED:** `npx vitest run custom/photography/album custom/ui/PersonalDialog.test.jsx`.
- [ ] **Implementare data bridge:** entry passa albumSource risolto e r2PublicUrl, non ricostruisce URL da cover. Loading grid renderSkeletons non pubblico? Esportare helper tramite API solo se riusato; alternativa skeleton HTML locale con proporzioni dichiarate, senza duplicare grid pronta. Stato ready usa solo griglia esistente; mostra header descrizione come testo, non HTML remoto.

```jsx
<div inert={viewerActive} aria-hidden={viewerActive || undefined}>
  <div ref={gridRef} className="photo-grid" />
</div>
<div ref={viewerContainerRef} />
```

Bridge crea AbortController per effetto, abortisce subito nel cleanup e distrugge
anche un handle arrivato tardivamente; ignora AbortError ma presenta errori reali.
Viewer dentro dialogo ma fuori wrapper inert; header dell'album inert mentre foto aperta.
PersonalDialog Tab considera soltanto controlli visibili/non inert: una sola trap utile.
Escape prima chiude foto tramite viewerRef.closeViewer(), poi album alla pressione successiva.
Apertura visualizzatore non aggiunge un secondo dialogo nativo; album resta unico
scroll owner, photo mode sospende scroll galleria e ripristina punto/focus alla chiusura.
Test reale top-layer, non basta aria-modal in jsdom.

- [ ] **Implementare superficie:** CSS personale carta/ombra con margini desktop, quasi fullscreen mobile; header Chiudi persistente e scroll content unico; safe-area e resize. Token R2, decorazione su pseudo-elementi pointer-events:none; niente texture che copra foto/focus o crop. Conservare photo-grid.css e breakpoint639/640; niente iframe della pagina album.

```css
.personal-dialog#photo-atlas-album {
  margin: auto;
  width: calc(100vw - 1rem);
  max-width: 72rem;
  max-height: calc(100dvh - 1rem);
}
@media (min-width:64rem) and (min-height:521px) {
  .personal-dialog#photo-atlas-album {
    width: min(72rem,calc(100vw - 4rem));
    max-height: calc(100dvh - 4rem);
  }
}
```

Questi limiti devono governare anche surface/content interni, altrimenti la vecchia
regola sheet può impedire il vero scroll. Usare fallback vh/svh e safe-area nei
padding interni; tutte le regole scoped all'album, menu/dialoghi Software invariati.
Non interpretare 64rem come nuovo breakpoint della griglia foto.
- [ ] **GREEN/checkpoint:** suite hook/bridge/dialog, build, test pagina standalone; commit `feat: present full album gallery above the photography atlas`.

### Task 3 — URL/history locale e integrazione dei link

**Files:** Create `custom/photography/album/album-history.js`, `album-history.test.js`, `useAlbumNavigation.js`, `useAlbumNavigation.test.jsx`; Modify `custom/photography/PhotoAtlas.jsx`, `PhotoAtlas.test.jsx`, `AlbumPrint.jsx`, `entry.test.jsx`.
**Interfaces:**
- `createAlbumHistory({window,allowedSlugs,onChange}) → {open(slug),replace(slug),close(),destroy()}`; allowedSlugs è getter `() → string[]` aggiornato dal catalogo corrente, non snapshot obsoleto.
- onChange(slug|null) notifica sola sessione locale. URL canonico non espone token/query.
- history.state chiave namespaced `photographyAlbum:{sessionId,slug,originUrl}`; preservare campi altrui.
- Snapshot origine/focus/scroll in memoria, mai DOM element in history.state.
- useAlbumNavigation coordina selectedSlug, Next e returnFocusTo; menu e album mutuamente esclusivi.

- [ ] **RED:** fake window/history per push/replace/back/pop; una sola entry aggiunta, Next replace, Back chiude, Forward riapre solo marker valida, stato estraneo non sovrascritto, unknown slug rifiutato, destroy rimuove listener. Test popstate non fa push.

```js
historyController.open('qa-a');
expect(fakeWindow.location.pathname).toBe('/qa-a');
historyController.replace('qa-b');
expect(fakeWindow.history.pushState).toHaveBeenCalledTimes(1);
expect(fakeWindow.history.replaceState).toHaveBeenCalledTimes(1);
historyController.close();
expect(fakeWindow.history.back).toHaveBeenCalledTimes(1);
```

Definire fakeWindow nel test con stack di URL/state e dispatch reale popstate; poi ripetere sequenza in browser.
Test close ripetuto prima di popstate produce un solo back; Back con foto aperta
chiude viewer e album senza listener/DOM residui. Link modifier Ctrl/Meta/Shift/Alt/middle
non preventDefault, normale primary gestito; opener rimosso ripiega su heading
catalogo o bussola. Catalogo hash preservato come originUrl.
- [ ] **Verificare RED:** `npx vitest run custom/photography/album custom/photography/PhotoAtlas.test.jsx`.
- [ ] **Implementare controller:** aprire solo slug noti del catalogo normalizzato; salvare originUrl completo e precedente state al primo open. Next replace sullo stesso marker, non nuove entry.
Chiudi fa back soltanto se entry attuale appartiene alla sessione valida, con
closePending per impedire doppi back prima dell'evento popstate. Se marker
non è più riconoscibile, chiudere UI senza back cieco; ripristinare origine con
replace solo quando URL è ancora quello dell'album gestito, preservando state estraneo.
Popstate aggiorna UI senza riscrivere stack; Forward di marker valido riapre. Se
album sparisce durante apertura, chiudere e correggere solo la propria entry.
Listener pagehide/destroy puliti, BFCache non-persisted coerente con entry.jsx.
Titolo documentale album durante overlay, ripristinato alla chiusura.

```js
function isPlainPrimary(event) {
  return !event.defaultPrevented && event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
// Solo questo caso viene preventDefault e aperto nell'overlay.
```

Integrare AlbumOverlay da stampa/catalogo, aria-haspopup=dialog e aria-controls
solo quando gestiti; stato iniziale null. Next attraversa tutto il catalogo, è
assente per count≤1. Ritorno da catalogo alla stessa posizione, da mappa allo
stesso trigger; resize/rimozione usa fallback con preventScroll. Nessun router
globale, flag query o localStorage della presentazione.
- [ ] **GREEN/browser:** stessa apertura da mappa/elenco, foto/Escape due livelli, Next→Back→Forward, Chiudi e reload `/qa-gallery` standalone; nuova scheda e pagina About/Software non alterate. Desktop1440, mobile390, landscape844×390 e639/640.
- [ ] **Commit/report:** `feat: keep canonical album URLs in photography overlay navigation`; review Codex su template API/lifecycle/history/top-layer prima di F2.5. Nessuna accettazione estetica o staging implicitamente chiusa.
