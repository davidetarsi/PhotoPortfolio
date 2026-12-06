# Acquisizione locale dell'atlante

Requisiti: Node.js >=22.12.0 e dipendenze del repository installate.

```sh
npm run atlas:source
```

Il comando effettua richieste esplicite alle fonti pubbliche descritte in
[`source.md`](./source.md), controlla HTTP, schema, assi, dimensioni e limiti,
e sostituisce la directory dati solo dopo aver validato l'intero batch. Non
sovrascrive una directory esistente per impostazione predefinita. Per acquisire
un nuovo snapshot sostituendo quello locale:

```sh
npm run atlas:source -- --replace
```

Ogni file sorgente deve restare entro 50 MiB decompressi; la griglia normalizzata
non può superare 250.000 campioni. Il manifest locale registra l'acquisizione,
hash e stride effettivi. Non rigenerare `source.json` durante build o test: la data
e i metadati di servizio sono una fotografia della singola acquisizione.

I pacchetti `d3-geo@3.1.1` e `d3-contour@4.0.2` sono dipendenze di sviluppo esatte
(licenza ISC). Le versioni sono predisposte per la generazione offline futura;
F2.1 non le importa nel runtime né genera ancora geometrie.
