# R3B Software — QA locale

Stato: implementazione locale pronta per la review finale Codex. La proposta desktop resta reversibile; artwork, font e teaser definitivi non sono approvati. Nessun gate live R0 viene chiuso da questa fase.

## Evidenze automatiche

| Controllo | Esito | Evidenza |
| --- | --- | --- |
| Selezione tra otto progetti, ordine del pannello e overflow | Pass | Test DOM: 3 chip primari, pannello prima degli altri 5, selezione dell'ottavo e Next con wrap |
| Stato selezionato, CTA e dettagli | Pass | Test DOM per aria-controls/aria-pressed, priorità delle CTA e assenza di promozione del repository |
| Loading/error con progetti stale e stato empty | Pass | Test DOM senza chip né pannello fittizi; accessi a Software, About e Fotografia conservati |
| Fotografia assente, rotta e nuova sorgente | Pass | Test DOM fallback esplicito e remount dell'immagine cambiando URL |
| Composizione della preview e pulizia mount | Pass | Un'unica SoftwareHome reale; fixture locali 0/1/3/8, CTA, stati, contenuti lunghi e pagehide |
| Dipendenze remote nella preview | Pass | Test DOM senza script o stylesheet remoti; link di esempio limitati a `example.com` |
| Suite completa | Pass | `npm test`: 100 file, 813 test passati, 1 saltato |
| Build di produzione | Pass | `npm run build`: Vite completata; incluse le pagine previste |
| Fixture R3B in `dist` | Pass | scansione di `dist` senza notice né contenuti sintetici |

## Checklist di review visuale e accessibilità

| Verifica | Esito |
| --- | --- |
| 320×900, 390×844, 768×1024, 1024×768, 1440×960 | Review browser finale Codex |
| 703/704/705×650 e 1023/1025×768 | Review browser finale Codex |
| 844×390 e 1024×1366 | Review browser finale Codex |
| Overflow orizzontale, testi lunghi, pannello sotto la scena e focus non tagliato | Review browser finale Codex |
| Space, Enter, selezione ottava, wrap e stato annunciato | Review browser finale Codex |
| Home vera senza progetti e recupero immagine in browser | Review browser finale Codex |
| Zoom browser, VoiceOver, reduced-motion effettivo su OS | R5; da eseguire esplicitamente |
| Fotografie reali, font distribuiti, artwork e teaser finali | N/A per la fixture locale; decisioni ancora aperte |

I test DOM verificano gli esiti osservabili nel markup e gli eventi React; non sostituiscono le misure browser né certificano WCAG, prestazioni con fotografie reali o comportamento live.
