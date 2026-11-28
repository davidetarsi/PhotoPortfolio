# Preview locale dell'atlante fotografico

Avviare `npm run photography:preview -- --count 8` nel repository. Il server sceglie una porta libera, ascolta solo su `127.0.0.1` e stampa l'URL effettivo `/fotografia`. `--count` accetta da 0 a 30 album.

Site, album, manifest e immagini SVG sono sintetici e restano in memoria nel processo. La preview applica `no-store` e `noindex`; non usa credenziali, non scrive nel catalogo o in R2 e restituisce 404 per risorse demo sconosciute. Chiudere con Ctrl+C.
