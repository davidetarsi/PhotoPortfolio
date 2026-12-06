# A0 — Recupero checkout e consolidamento — Implementation Plan

> **For agentic workers:** un solo Luna 6 esegue questo piano; il coordinatore fa la review finale prima di A1. Usare la documentazione di esecuzione pertinente; le scelte dell'utente prevalgono sul dispatch di reviewer aggiuntivi.

**Goal:** ricostruire un checkout completo e stabile conservando il lavoro residuo R4/R5-S.
**Architecture:** checkout nativo dal commit verificato, sovrapposizione dei soli file ancora presenti, archivio locale di recupero e checkpoint del risultato verificato.
**Tech Stack:** Git, macOS, rsync/tar, Node >=22.12.0, npm/Vitest/Vite.
**Spec:** `docs/superpowers/specs/2026-10-05-autonomous-local-preparation-design.md`.

## Global Constraints

- Lavorare in `/Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio`, branch `codex/personal-autonomous-prep-2026-10-05`, base `b86bbd2c86fa7be745f75e261d853978d9b8d344`.
- Sorgente residua `/private/tmp/photoportfolio-m3-YOnwQjJ7`; manca `.git` e parte dei file tracciati. Non cancellare, non fare prune, non trattare assenze come cancellazioni volute.
- Il coordinatore ha già creato workspace e branch. Piani/spec nuovi in `docs/superpowers/` devono essere preservati dalla sovrapposizione.
- Non modificare il checkout principale `staging` né incorporare la sua `.gitignore` o i suoi documenti non pertinenti. L'unico input nuovo dal principale è l'indice `docs/roadmaps/2026-10-05-indice-piani-autonomi.md`.
- Nessun secret, stato Terraform, `node_modules`, `dist`, `.wrangler` o scratch nei commit. Nessun push/merge/deploy.
- La build normale deve continuare a generare zero progetti; quattro gate live OPEN.

## Review Focus

1. File assenti nella sorgente: conservarli dal commit base, verificando `vite.config.js`, `custom/software/project-schema.js`, `chrome.js` e `src/api/index.js`.
2. File nuovi R4/R5: inventario e diff devono includerli tutti, incluse bozze e preview.
3. Configurazioni private: nessun valore o file sensibile nel report pubblico o nei commit.
4. Stato documentale: review R5-S conclusa e R5-QA ancora aperta, senza false chiusure live.
5. Checkout principale e sorgente residua: nessuna modifica o rimozione durante il recupero.

### Task 1: Recuperare, verificare e consolidare il checkpoint

**Files:** preservare i file esistenti; recuperare dalla sorgente residua file presenti sotto `custom/`, `src/`, `scripts/`, `docs/`, `infra/`, `config/` e file root; modificare `README.md`, indice e QA R5-S per riferimenti/stato; creare `docs/qa/2026-10-05-a0-recovery.md`. Archivio e inventario sotto `.superpowers/recovery/`, mai tracciati.

**Interfaces:** consuma snapshot residuo e commit base; produce checkout completo, SHA consolidato e report di recupero per A1–A4.

- [ ] Inventariare i file residui senza leggere/stampare credenziali. Registrare conteggi dei tracciati presenti/mancanti e dei file nuovi rispetto alla base. Prima della copia verificare che tutte le directory di lavoro siano quelle esplicite sopra.
- [ ] Creare archivio dei sorgenti residui sotto `.superpowers/recovery/`, escludendo cartelle runtime e credenziali. Per l'overlay usare la stessa lista di esclusione, senza `--delete`:

```sh
rsync -a --exclude=.git --exclude=node_modules --exclude=dist --exclude=.wrangler --exclude=.superpowers --exclude=.claude --exclude='.env*' --exclude=wrangler.json --exclude=terraform.tfvars --exclude='terraform.tfstate*' /private/tmp/photoportfolio-m3-YOnwQjJ7/ /Users/davide/.codex/worktrees/personal-autonomous-prep/PhotoPortfolio/
```

- [ ] Confrontare ogni file residuo pertinente con il corrispondente recuperato; il report nomina eventuali esclusioni. I file della base mancanti nella sorgente restano presenti. Verificare assenza di cancellazioni con `git diff --diff-filter=D --name-only`.
- [ ] Copiare soltanto l'indice nuovo dal checkout principale; aggiornare stato: perimetro e A3 approvati, esecuzione autorizzata, piani A0–A4 scritti. Aggiungere nel README link a indice/spec/piani e QA; correggere l'intestazione QA R5-S che dice ancora review pendente.
- [ ] Installare dipendenze con `npm ci --prefer-offline --no-audit` nel nuovo checkout. Conservare `wrangler.json` dalla base: non copiare dati remoti o eseguire `infra:sync`.
- [ ] Eseguire `npm test`, `npm run build`, `git diff --check`; verificare indice generato `[]`, assenza di bozze in `dist` e assenza di cancellazioni inattese. Registrare output reale e SHA base nel QA.
- [ ] Self-review del diff e commit locale dei soli file pertinenti. Usare una lista esplicita di file, mai `git add .` su directory di recupero. Il report finale include SHA, comandi/esiti, file preservati e concern; il coordinatore verifica il commit prima di A1.

**Acceptance:** baseline completa, nessuna perdita dei residui pertinenti, nessun cambio al principale/sorgente, suite/build verdi, documentazione raggiungibile e commit locale recuperabile.
