# M2 + M3 — carta fotografica del sito personale

**Obiettivo:** aggiornare `/fotografia` al concept desktop/mobile del mockup `photo_2026-09-30_10-54-20.jpg`, mantenendo le interazioni M3 e i dati reali degli album. Il riferimento visivo è in `/Users/davide/Downloads/`; non è un asset da pubblicare.

**Base:** branch personale `codex/personal-photography-concept-v2`, derivato da M3 (`86f3a45`). Il template upstream e il checkout `staging` restano invariati. React è già montato solo nella pagina personale; non introdurre librerie, API o modelli dati nuovi.

## 1. Composizione visiva M2

**File:** `custom/photography/PhotoAtlas.jsx`, `custom/photography/photo-atlas.css`; se strettamente necessario, `custom/pages/fotografia.html`.

- Sostituire la griglia “intro + hero separato + riquadro mappa” con una carta nautica dominante. Identità su etichetta di carta, mare/costa, rotta/pin, rosa dei venti e cornice sono elementi CSS/SVG decorativi, non coordinate o luoghi attribuiti alle foto.
- Collocare le *vere* `coverUrl` degli album in schede fotografiche tipo stampa/Polaroid sulla carta, con titolo e descrizione reali. Nessun album/luogo/anno fittizio; se la copertina manca, scheda testuale intenzionale, non immagine rotta. L'eventuale `site.heroUrl` resta utilizzato come foto di apertura non attribuita a un album; se manca, nessun riquadro vuoto.
- Trasformare il pannello inferiore in “giornale di bordo” con anteprima della serie selezionata, titolo, descrizione e CTA. Mantenere il guscio di navigazione condiviso: non riprodurre alla lettera le voci del mockup, perché il sito non ha ancora quelle pagine.
- Desktop: carta larga con foto distribuite e pannello editoriale orizzontale. Mobile: carta e schede leggibili senza overflow orizzontale, pannello sotto la carta, CTA facilmente toccabili. Evitare che etichetta e copertine si sovrappongano a 320–390 px; rispettare `prefers-reduced-motion`.

## 2. Comportamento M3 e contenuti

**File:** `custom/photography/PhotoAtlas.jsx`, `custom/photography/PhotoAtlas.test.jsx`.

- Conservare selezione indipendente dal link diretto `/${slug}`, `aria-pressed`, aggiornamento del pannello/CTA e “Prossima serie”. Gli album oltre i primi tre rimangono raggiungibili e selezionabili, in una sezione ordinata sotto la carta.
- Gestire `cards === null`, lista vuota, copertine mancanti e modifica dei dati dopo la selezione senza foto o contenuti inventati. Alt significativo per immagini di contenuto; SVG/pin decorativi nascosti alle tecnologie assistive; focus visibile e ordine da tastiera coerente.
- Aggiornare i test mirati per verificare copertine vere nella carta e nel pannello, fallback senza copertina, link/selection/overflow e stati vuoto/errore. Conservare i test di bootstrap della pagina.

## 3. Verifica e confini

Eseguire `npx vitest run custom/photography/PhotoAtlas.test.jsx custom/photography/entry.test.jsx custom/photography/page-shell.test.js`, `npm run build`, `git diff --check`; controllare `/fotografia` nel browser a desktop e mobile. Non modificare `src/`, configurazioni Cloudflare/R2, dati degli album o pagine software; niente push, merge o deploy in questo step.

**Accettazione:** il mockup è riconoscibile nella gerarchia (carta + foto + giornale) su desktop e mobile, ma ogni testo/foto cliccabile proviene dal sito; M3 resta funzionante; nessun terzo album viene creato per imitare il mockup. Il prossimo M4 resta il passaggio di QA/accessibilità approfondito e verifica con foto reali in staging.
