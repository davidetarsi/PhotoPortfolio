# R3B Software — QA locale

Stato: implementazione locale revisionata da Codex il 2026-10-02, dopo implementazione e correzioni di un solo Luna6. La proposta desktop resta reversibile; artwork, font e teaser definitivi non sono approvati. Nessun gate live R0 viene chiuso da questa fase.

## Evidenze automatiche

| Controllo | Esito | Evidenza |
| --- | --- | --- |
| Selezione tra otto progetti, ordine del pannello e overflow | Pass | Test DOM: 3 chip primari, pannello prima degli altri 5, selezione dell'ottavo, wrap e fallback dopo rimozione |
| Selezione rimossa dopo il rerender | Pass | Test DOM: selezione dell'ottavo, fixture ridotta a 1, primo progetto selezionato e Next assente |
| Stato selezionato, CTA e dettagli | Pass | Test DOM per aria-controls/aria-pressed, priorità delle CTA e assenza di promozione del repository |
| Loading/error con progetti stale e stato empty | Pass | Test DOM con titolo e messaggio; nessun chip o pannello fittizio; accessi a Software, About e Fotografia conservati |
| Annuncio della selezione | Pass | Regione polite/atomic separata, testo limitato al titolo; pannello visibile senza live region |
| Componenti responsive del circuito | Pass locale | Il layer decorativo è confinato alla scena; il clipping non include i controlli e il loro focus |
| Fotografia assente, rotta e nuova sorgente | Pass | Test DOM fallback esplicito e remount dell'immagine cambiando URL |
| Composizione della preview e pulizia mount | Pass | Un'unica SoftwareHome reale; fixture locali 0/1/3/8, CTA, stati, contenuti lunghi e pagehide |
| Dipendenze remote nella preview | Pass | Test fixture legge HTML/import reali e verifica che script, stylesheet e moduli siano locali; link sintetici su `example.com` |
| Test mirati del follow-up review | Pass | `npx vitest run custom/landing/SoftwareHome.test.jsx docs/design/r3b/preview.test.jsx`: 22 test passati |
| Suite completa (implementazione iniziale) | Pass | `npm test` sul commit Task 1: 100 file, 813 test passati, 1 saltato |
| Suite completa finale, indipendente | Pass | Codex sul commit `fd1de92`: 100 file, 816 test passati, 1 saltato |
| Build di produzione | Pass | `npm run build` dopo i fix review: Vite completata; incluse le pagine previste |
| Fixture R3B in `dist` | Pass | scansione di `dist` senza notice né contenuti sintetici |

## Checklist di review visuale e accessibilità

| Verifica | Esito |
| --- | --- |
| 320×900, 390×844, 768×1024, 1024×768, 1440×960 | Pass locale, misure sotto |
| 703/704/705×650 e 1023/1025×768 | Pass locale, misure sotto |
| 844×390 e 1024×1366 | Pass locale, misure sotto |
| Overflow orizzontale, testi lunghi, pannello sotto la scena e focus non tagliato | Pass sui blocchi e controlli verificati |
| Space, Enter, selezione ottava, wrap e stato annunciato | Pass tastiera/DOM; VoiceOver non provato |
| Home vera senza progetti e recupero immagine in browser | Pass home320/1440px e fixture foto rotta→valida |
| Zoom browser, VoiceOver, reduced-motion effettivo su OS | R5; da eseguire esplicitamente |
| Fotografie reali, font distribuiti, artwork e teaser finali | N/A per la fixture locale; decisioni ancora aperte |

I test DOM verificano gli esiti osservabili nel markup e gli eventi React; non sostituiscono le misure browser né certificano WCAG, prestazioni con fotografie reali o comportamento live.

## Review finale Codex

Range prodotto `0a6ed6d..fd1de92`. Prima consegna `23f29b2`: test verdi, ma a320px il documento misurava380px per il circuito e la composizione terminale/chip non soddisfaceva ancora la spec. Correzioni affidate allo stesso Luna6: SVG originale confinato nella sola scena decorativa, terminale separato, nodi dei chip, pannello sotto la scena, titoli degli stati, annuncio polite limitato al titolo, fallback foto leggibile, hover senza trasformazione in reduced-motion e test di rimozione della selezione ripristinato.

**Spec compliance: Pass nel perimetro locale. Qualità: accettabile con un rilievo minore della sola preview, sotto.** Nessun rilievo bloccante noto nel prodotto verificato. Pin/artwork e proporzioni finali restano rifiniture da approvare, non una replica pixel-perfect del JPG.

### Matrice browser misurata

Una sola SoftwareHome reale con8progetti e nome/titoli/sintesi/tecnologie senza spazi. In ogni riga: larghezza documento uguale al viewport; nessuna intersezione fra intro/scena/pannello/lista/teaser; nessun blocco principale fuori dai bordi; target principali alti almeno44px; pannello prima della lista aggiuntiva.

| Viewport reale CSS px | Colonne chip primari |
| --- | ---: |
| 320×900 | 1 |
| 390×844 | 1 |
| 768×1024 | 2 |
| 1024×768 | 3 |
| 1440×960 | 3 |
| 703×650 | 1 |
| 704×650 | 2 |
| 705×650 | 2 |
| 1023×768 | 2 |
| 1025×768 | 3 |
| 844×390 | 1 |
| 1024×1366 | 1 |

Due misure iniziali restituivano dimensioni precedenti: scartate e ripetute fino a confermare1025×768 e1024×1366. Ripristino dimensione browser riconfermato a425×664; nessun override lasciato attivo.

Space sull'ottavo: selezione/CTA prodotto8 aggiornate, focus sul chip con outline3px, live region solo titolo. Enter su “Prossimo”: primo progetto, una selezione, CTA prodotto1, focus sul bottone. Priorità CTA verificata via UI: prodotto/store/case study/assente con soli dettagli interni, senza aprire link demo. Loading/error con props stale non rendono chip/pannello; empty ha titolo; una voce non rende Next. Foto rotta: fallback e zero immagini broken; ritorno alla fonte valida: immagine caricata e fallback rimosso.

Home reale `/` a320×900 e1440×960: Davide Tarsi, zero progetti/pannelli, messaggio empty, un solo nav/tema, fotografia raggiungibile, nessun overflow. Fotografie reali indisponibili nel contesto locale: verificato fallback, non consegna foto R2.

### Verifiche indipendenti

- `npm test`:100 file,816 passati/1 saltato, exit0 (13.84s).
- `npm run build`:117 moduli, exit0; prebuild0 progetti come atteso.
- `git diff --check` pulito; prodotto solo in `custom/landing/`. Invariati `src`, config/infra/content, fotografia R3A, token/primitive/nav/pagine Software e dipendenze.
- Notice/fixture e directory preview R3B assenti da `dist`; HTML index/software/fotografia/about/album con un solo tema custom, admin con zero.
- Campioni colori effettivi: testo/surface13.39:1, testo/bg15.88:1, muted/surface10.42:1, accent/surface8.94:1, border/surface5.05:1, label primaria/accent10.60:1. Non copre ogni stato né certifica accessibilità.

### Checklist UX

Pass è limitato agli elementi misurati; N/A significa fuori ambito R3B, non verifica positiva.

| Categoria | Esito/evidenza |
| --- | --- |
| Target/font corpo/didascalie/spaziatura | Pass, token R2 e target≥44px |
| Gerarchia/coerenza/palette scura/elevazione | Pass locale, terminale/scena/scheda; proporzioni finali aperte |
| Attivo/inattivo/colore non unico segnale | Pass, aria-pressed e bordo/underline inset |
| Rigature/icone/feedback/transizioni | Pass controllo CSS e native UI; latenza input non misurata |
| Riduzione movimento | Pass CSS incluso hover; N/A prova OS, R5 |
| Contrasto testo/controlli/focus | Pass campioni sopra e outline3px osservato |
| Ordine focus/non oscuramento/alternative gesture | Pass percorsi Space/Enter, non audit AT completo |
| Screen reader/testo200%/Switch Control/thumb zone/notch | N/A prove manuali/device R5 non svolte |
| RTL/LTR/light mode della home | N/A italiano LTR e tema Software scuro |
| Zoom foto/galleria/dialoghi/transizioni navigazione | N/A, nessuna modifica di questi sistemi |
| Compliance WCAG2.2 completa | N/A certificazione; prove manuali R5 aperte |
| Autenticazione accessibile/inserimento ridondante | N/A, nessun form/auth modificato |
| Empty/messaggi errore/percorso alternativo | Pass, titoli/messaggi e indice/About/Fotografia |
| Retry rete | N/A nuova API retry; indice raggiungibile, mount invariato |
| Conferme distruttive/undo/crash recovery | N/A nessuna mutazione/persistenza nuova |

**Rilievo minore differito:** nella fixture dev la nav fissa copre il notice iniziale (notice top16px, nav bottom60px a1280px). Non coinvolge la home prodotto, che riserva spazio nav. Correggere il padding della shell preview al prossimo giro QA; non dichiarato risolto.

Priorità residue:1) approvare proporzioni/artwork con contenuti R4;2) zoom/VoiceOver/movimento OS in R5;3) spazio nav della fixture e prove foto/font reali. Nessun push, merge, deploy, nuovo audit npm o verifica Cloudflare in R3B.

**Da chiudere:** bucket privati reali; protezioni configurate; eventuale migrazione messaggi; verifica completa in staging. Registro: [R0](../../security/r0-baseline.md).
