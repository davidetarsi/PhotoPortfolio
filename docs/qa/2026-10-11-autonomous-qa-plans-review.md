# Self-review dei piani QA01–QA08

11 ottobre 2026, Codex. Review della pianificazione, non dell'implementazione.
La base riletta è `2be9243`; il codice prodotto non è stato modificato e non sono
stati avviati agenti, suite applicative, login o operazioni sulla VPS in questo turno.

Verifica documentale finale: 8 piani / 16 task, 13 documenti, 91 collegamenti locali
risolti, 10 esempi JavaScript controllati con `node --check`, fence bilanciate,
nessun segnaposto o pattern di credenziale rilevato, `git diff --check` senza rilievi.
Controllo sintattico e di copertura dei piani: nessun test del futuro software eseguito.

## Copertura della specifica

| Requisito | Piano / prova prevista |
| --- | --- |
| Riutilizzo suite, un comando e report onesti | QA01: missing/zero/skip/duplicate, report ed exit finali |
| Portabilità e cleanup browser | QA01: channel opt-in, sandbox, timeout/gruppi di processo |
| Regressioni visive, font/env e approvazione | QA02: capture distinto da compare, hash, RED/GREEN e gate Linux |
| Frontend -> runtime Worker -> R2 locale | QA03: HTTP vero, storage privato, mock outbound, reset |
| Backup indipendente dal Mac e lavoro recuperabile | QA04 + QA07: cifratura, export/restore hash, bundle non eliminati |
| Recovery e manutenzione autorizzati | QA04: packet/digest, defer esplicito e verifica post-boot |
| Host condiviso, isolamento, runtime e limiti | QA05: utente dedicato, controller/root readonly, cgroup/network/sandbox |
| Esecuzione senza SSH/Mac | QA05 + QA08: servizio e nuova sessione, interruzioni/lock |
| AI solo quando utile e con budget | QA06: NOT_NEEDED, mock, schema, auth/model/costi separati |
| Fix circoscritto e review indipendente | QA07: RED reale, scope/SHA, massimo tentativi e consegna |
| Prove negative, consultazione e retention | QA08: CANCELLED, traversal/HTML, quota e delivery protetti |
| Nessun deploy o chiusura gate sito | Tutti: G-PLAN e H1–H5/C1–C5 distinti |

## Correzioni fatte durante la review

- Aggiunto `maintenanceReason` al contratto invece di farlo comparire solo nel testo.
- La verifica del bucket pubblico usa `_messages/`, prefisso reale del codice,
  evitando un test che sarebbe sempre verde sul prefisso sbagliato.
- Il root del harness Worker è isolato per non caricare env personali del checkout.
- Un run verde genera NOT_NEEDED, non una richiesta d'intervento umano o chiamata AI.
- Aggiunto export cifrato degli artefatti di consegna: il backup amministrativo
  esistente non salva i branch/patch solo locali.
- Esplicitate firme comuni ExecImpl e argv del modello senza comandi-placeholder.
- Core/extended e gate visuali separati: tecnicamente testabile non significa design approvato.

## Limiti e punti aperti

La richiesta approva la stesura e il metodo sequenziale, non parametri che non sono
stati scelti. Gli adapter backend sono pianificati; destinazione offsite, retention,
chiave/recovery, maintenance, trasferimento codice e auth/budget AI restano input
operator-owned. La loro assenza deve fermare l'applicazione remota, non essere
compensata con valori inventati. Non serve sceglierli per implementare QA01–QA03.

Il confronto visivo Linux richiede ambiente/riferimenti approvati dopo il bootstrap.
MSW/Workerd e sandbox Linux devono essere provati: una limitazione non autorizza
rete/secret reali o flag bypass. Le versioni indicate sono candidate fissate per
il piano, da controllare prima di installazione, non una promessa di compatibilità.

Restore di archivio con hash concorde non prova ricostruzione di Coolify/SQLite;
restore drill completo resta separato. Diagnosi/fix AI restano opzionali per
l'accettazione deterministica e non rimpiazzano review o accettazione umana del sito.

L'indice definisce dipendenze, gate e ledger. Prima dell'implementazione Davide
conferma il pacchetto effettivamente scritto; metodo già scelto e non da ridiscutere:
un Luna 6 alla volta, review Codex, poi piano successivo eseguibile.
