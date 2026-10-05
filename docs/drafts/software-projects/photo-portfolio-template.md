# Photo Portfolio Template — bozza non pubblicabile

> **Bozza locale ricavata dal README pubblico** (`main` a `e1e0fd42894dc4c16e97015d15eea87e22d39401`). Non spostare in `content/projects/` né pubblicare senza revisione e approvazione di Davide. La cover associata è un placeholder grafico, non uno screenshot del prodotto.

## Dati provvisori

- Titolo e slug proposti: Photo Portfolio Template (`photo-portfolio-template`).
- Riepilogo proposto per la card: template open source per un portfolio fotografico: gestisci album, foto e copertine da una dashboard protetta, senza modificare il codice per ogni aggiornamento.
- Tecnologie citate nel README: JavaScript, Vite, Cloudflare Workers, Cloudflare R2, Terraform.
- Link pubblico: [repository GitHub](https://github.com/davidetarsi/PhotoPortfolioTemplate).
- Ruolo personale, stato attuale delle funzionalità, risultato da evidenziare e `status` editoriale: da confermare.
- CTA: il README indica che demo live e screenshot del template sono ancora da aggiungere; non presentare la repository come demo online.
- Cover provvisoria: `photo-portfolio-template-draft-cover.svg` in questa directory. Sostituire con uno screenshot autorizzato.

## Problema

Il README individua due alternative poco pratiche per un portfolio fotografico: abbonarsi a una piattaforma che impone il proprio modello, oppure mantenere un sito statico che richiede un nuovo deploy ogni volta che si aggiungono o modificano foto.

## Soluzione

Il template mantiene il sito statico e usa Cloudflare R2 per le fotografie e una dashboard protetta da Cloudflare Access per gestire album e immagini. Dalla dashboard si possono caricare e riordinare le foto, scegliere le copertine e modificare i dati del sito: gli aggiornamenti editoriali non richiedono un nuovo deploy.

Il repository documenta anche Terraform o configurazione manuale dell'infrastruttura, tre varianti di card e la generazione degli header di sicurezza a partire dalla configurazione del progetto. La demo pubblica e gli screenshot sono indicati nel README come ancora da aggiungere: il link di questa bozza porta quindi alla repository, non a una demo online.

## Risultato

Da scrivere dopo aver concordato il ruolo di Davide, verificato lo stato delle funzionalità e scelto un risultato concreto da raccontare. Non aggiungere metriche o claim non verificati.
