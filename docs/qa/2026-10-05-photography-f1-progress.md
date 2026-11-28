# Fase 1 — Registro esecuzione e review

Data: 2026-10-05. Baseline documentale: `fc76c29`.
La richiesta di Davide autorizza scrittura dei piani ed esecuzione locale sequenziale
con un Luna 6 alla volta e review Codex prima del successivo. Non richiedere nuovi
check-in intermedi ordinari; nessun push, merge o deploy.

## Coda e preflight dei contratti

| Piano | Produce/consuma | Verifica di consistenza prima dell'avvio |
| --- | --- | --- |
| [F1.1](../superpowers/plans/2026-10-05-photography-f1-1-compass-navigation.md) | Link condivisi, CompassMenu, PersonalDialog, loading PhotoAtlas | Menu dal primo render; nav vanilla invariata; pannello ancora inline fino a F1.3. |
| [F1.2](../superpowers/plans/2026-10-05-photography-f1-2-immersive-layout.md) | Consuma shell/nav F1.1; modifica solo composizione | Hero omesso solo qui; nessuna API geografica; layout non anticipa scheda. |
| [F1.3](../superpowers/plans/2026-10-05-photography-f1-3-album-sheet.md) | Consuma dialogo; aggiunge album allo stato unico | Assenza selezione/fallback iniziale; mantiene ID/link e Next; aggiorna test vecchi. |
| [F1.4](../superpowers/plans/2026-10-05-photography-f1-4-series-and-states.md) | Consuma stato/dialogo; aggiunge series-list | Un overlay solo, opener smontato gestito dalla bussola, tutti i record raggiungibili. |
| [F1.5](../superpowers/plans/2026-10-05-photography-f1-5-integrated-qa.md) | Consuma interazioni e aggiorna QA/preview | Non pretende pannello già aperto; slow readiness separata dalla presenza di h1. |

File/interfacce condivisi: F1.1/F1.2 entry/shell e CSS; F1.1/F1.3 dialogo e PhotoAtlas;
F1.2/F1.3 layout scheda; F1.3/F1.4 stato e AlbumPrint; F1.1–F1.4/F1.5 selettori
browser e fixture. Nessun task richiede cambi a router, contenuti o infrastruttura.

Scelta operativa: dialog nativo e portal personale per riusare comportamento modale;
gli effetti reali di focus trap/inert sono verificati in browser, non dedotti da jsdom.
I piani sono blocchi sequenziali; requisiti finali incompleti nei checkpoint intermedi
non devono essere dichiarati già conclusi.

## Evidenze iniziali

- Baseline: `npm test` — 112 file, 959 PASS, 3 skipped, exit 0.
- Server Vite locale `http://127.0.0.1:5174/fotografia`, loopback; pagina aperta e
  osservata prima delle modifiche. Copertine seed non disponibili in questa preview:
  sono fallback, non fotografie pubblicate o test di dati R2 reali.
- Review per piano svolta dal coordinatore come richiesto da Davide; nessun agente
  reviewer aggiuntivo, nessuna implementazione prodotto svolta dal coordinatore.

## Avanzamento

- [x] Piani scritti e dipendenze controllate.
- [x] F1.1 implementata / review: APPROVED (specifica e qualità) dopo rimozione della bussola duplicata; root ha verificato 966 PASS, 3 skipped, build 122 moduli e diff check.
- [x] F1.2 implementata / review: `c32b9b3`, APPROVED (specifica e qualità); 966 PASS, 3 skipped, build e diff check verdi. Geometria reale rinviata a F1.5.

Adattamento F1.2: aggiornate anche fixture/test della preview R3 che richiedevano
la hero ora omessa. Copertine album e stati restano coperti; costo se errato:
riabilitare il solo controllo della preview, senza cambiare i dati del sito.
- [x] F1.3 implementata / review: `5139824`, APPROVED (specifica e qualità); suite indipendente sul commit finale: 113 file, 971 PASS, 3 skipped, diff check verde. Build 123 moduli verificata dall'implementatore. Corretti header della scheda e token CSS nel portal; comportamento nativo reale verificato in F1.5.
- [x] F1.4 implementata / review: `022f3e2`, APPROVED (specifica e qualità); root ha ripetuto i 42 test mirati e diff check. Suite finale implementatore: 113 file, 976 PASS, 3 skipped; build verde. Dialogo unico `photo-atlas-overlay`, massimo tre stampe e lista completa ordinata; focus reale da certificare in F1.5.

Adattamento F1.4: aggiornati i soli test legacy CSS/R3 per lista su richiesta e ID
unico; mantenute coperture su album, fallback e wrapping. Nessuna variazione dati.
- [x] F1.5 QA integrata / review finale: `0f2c003`, APPROVED (specifica e qualità). Root ha ripetuto sul commit finale: 113 file, 978 PASS, 3 skipped, build 124 moduli e diff check verdi. Matrice Chrome verificata: 74 casi, 21 fotografici, zero errori/violazioni axe, 60 cicli focus corretti; screenshot presenti, otto slug ordinati e menu durante slow load confermati. HTTP opt-in 5/5 verificato dall'implementatore. [Report e limiti](2026-10-05-photography-immersive-phase-1.md).
- [ ] Davide approva il confronto visivo.

Adattamenti F1.5: test HTTP su porta effimera per preservare la preview già attiva;
default 4175 invariato e coperto da unit test. Misure del focus con tolleranza
esplicita di 1 CSS px, non modifica del prodotto. Readiness del tema prima di axe:
rimossi gli override colore sperimentali perché i casi settled passano senza di essi.
Fix prodotto mantenuti: ripristino scroll e ciclo Tab/Shift+Tab del dialogo.
I warning scrollTo di jsdom sono documentati; non certificano lo scroll reale.

**Aperti:** bucket privati reali; protezioni configurate; eventuale migrazione
messaggi; verifica completa in staging. Fase 2 geografica, contenuti pubblicabili,
origine canonica/slug, zoom/VoiceOver/telefono reale e release restano separati.
