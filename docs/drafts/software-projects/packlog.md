# PackLog — bozza non pubblicabile

> **Bozza locale ricavata dal README pubblico** (`main` a `d502974285a388019ceccc5a93f81181588b351c`). Non spostare in `content/projects/` né pubblicare senza revisione e approvazione di Davide. La cover associata è un placeholder grafico, non uno screenshot del prodotto.

## Dati provvisori

- Titolo e slug proposti: PackLog (`packlog`).
- Riepilogo proposto per la card: app mobile per gestire l'inventario di più case e preparare i viaggi con checklist, modelli e stati degli oggetti.
- Tecnologie citate nel README: Flutter, Dart, Riverpod, Drift, SQLite, GoRouter, Freezed, Geoapify.
- Link pubblico: [repository GitHub](https://github.com/davidetarsi/PackLog).
- Ruolo personale, stato attuale delle funzionalità, risultato da evidenziare e `status` editoriale: da confermare.
- CTA: il README include GIF dimostrative; non è stato individuato un link a una demo interattiva o a uno store.
- Cover provvisoria: `packlog-draft-cover.svg` in questa directory. Sostituire con uno screenshot autorizzato.

## Problema

Il README descrive la difficoltà di tenere aggiornato l'inventario degli oggetti quando si gestiscono più abitazioni o si viaggia spesso.

## Soluzione

PackLog è presentata come un'app iOS e Android per gestire case, oggetti e viaggi. Include modelli di inventario per velocizzare la configurazione, stati degli oggetti come “disponibile” e “in viaggio”, e checklist di preparazione legate al viaggio. Il README documenta anche backup e ripristino del database, con copia di sicurezza prima dell'importazione e rollback se la verifica dello schema non riesce.

Il README documenta un'architettura feature-first basata su principi di Clean Architecture. Per i dati usa Drift e SQLite; per conservare lo stato degli oggetti com'era al momento della partenza, il progetto crea snapshot degli oggetti associati al viaggio invece di affidarsi solo ai record correnti dell'inventario.

## Risultato

Da scrivere dopo aver concordato il ruolo di Davide, verificato lo stato delle funzionalità e scelto un risultato concreto da raccontare. Non aggiungere metriche o claim non verificati.
