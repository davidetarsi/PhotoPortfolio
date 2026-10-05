# Photo Portfolio Template — bozza non pubblicabile

> **Bozza locale ricavata dal README pubblico.** Non spostare in `content/projects/` né pubblicare senza revisione e approvazione di Davide. La cover associata è un placeholder grafico, non uno screenshot del prodotto.

## Dati provvisori

- Titolo e slug proposti: Photo Portfolio Template (`photo-portfolio-template`).
- Riepilogo proposto: template open source per un portfolio fotografico aggiornabile dalla dashboard: album e foto si gestiscono senza intervenire sul codice a ogni modifica.
- Tecnologie citate nel README: JavaScript, Vite, Cloudflare Workers, Cloudflare R2, Terraform.
- Link pubblico: [repository GitHub](https://github.com/davidetarsi/PhotoPortfolioTemplate).
- Ruolo personale, stato attuale delle funzionalità, risultato da evidenziare e `status` editoriale: da confermare.
- CTA: il README indica che demo live e screenshot del template sono ancora da aggiungere; non presentare la repository come demo online.
- Cover provvisoria: `photo-portfolio-template-draft-cover.svg` in questa directory. Sostituire con uno screenshot autorizzato.

## Problema

Il README individua due alternative poco pratiche per un portfolio fotografico: abbonarsi a una piattaforma che impone il proprio modello, oppure mantenere un sito statico che richiede un nuovo deploy ogni volta che si aggiungono o modificano foto.

## Soluzione

Il template mantiene il sito statico e usa Cloudflare R2 per le fotografie e una dashboard protetta da Cloudflare Access per gestire album e immagini. Dalla dashboard si possono caricare e riordinare le foto, scegliere le copertine e modificare i dati del sito senza aggiornare il codice a ogni intervento editoriale.

Il repository documenta anche Terraform o configurazione manuale dell'infrastruttura, tre varianti di card e la generazione degli header di sicurezza a partire dalla configurazione del progetto.

## Risultato

Da scrivere dopo aver concordato il ruolo di Davide, verificato lo stato delle funzionalità e scelto un risultato concreto da raccontare. Non aggiungere metriche o claim non verificati.
