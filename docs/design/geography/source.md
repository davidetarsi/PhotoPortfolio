# Provenienza delle fonti dell'atlante

Gli input locali dell'atlante si trovano in `scripts/maps/data/`, fuori da `public/`.
Sono acquisiti solo con `npm run atlas:source`; `npm run build` non scarica né rigenera
questi file. Il manifest `source.json` congela URL effettivi, revisione, versioni,
hash SHA-256 dei byte decompressi, data di acquisizione e attribuzione.

Natural Earth ([catalogo 1:10m](https://www.naturalearthdata.com/downloads/10m-physical-vectors/), [termini](https://www.naturalearthdata.com/about/terms-of-use/)) fornisce due dataset distinti: Land 1:10m 5.1.1 per il riempimento
e Coastline 1:10m 4.1.0 per il tratto costiero. Entrambi sono presi dalla revisione
immutabile indicata nel manifest del repository `nvkelso/natural-earth-vector`.
I dati sono di pubblico dominio; attribuzione consigliata: “Made with Natural Earth.”
La scala 1:10m è una scala cartografica generalizzata, non una precisione di dieci
metri. Il layer land non va usato per disegnare i bordi del ritaglio come costa.

La batimetria usa il prodotto [EMODnet Digital Bathymetry DTM 2024](https://emodnet.ec.europa.eu/en/bathymetry), variabile
[`elevation` dal servizio ERDDAP](https://erddap.emodnet.eu/erddap/griddap/bathymetry_dtm_2024.html). I termini del [prodotto EMODnet](https://emodnet.ec.europa.eu/en/terms-use-emodnet-online-services-data-and-data-products) dichiarano CC BY 4.0 e l'attribuzione richiesta. Il valore è in metri rispetto a LAT; negativo
significa sotto il datum. Il prodotto è un modello interpolato e non è per
navigazione o sicurezza in mare. La griglia acquisita è decimata con lo stride
riportato in `source.json`; la spaziatura effettiva non va descritta come la
risoluzione nativa di circa 1/16 di minuto d'arco. NoData resta `null`; non viene
interpolato. Attribuzione richiesta dai termini EMODnet:

> This data product was created by EMODnet, and is owned by the EU and licensed under the Creative Commons Attribution 4.0 International (CC BY 4.0) license.

Citazione del prodotto: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry
(DTM 2024), DOI `10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1`.

Le condizioni si applicano al prodotto composito DTM; non attribuiscono o
trasferiscono licenze dei singoli rilievi sottostanti. La pagina ufficiale EMODnet
precisa che l'accesso ai dati di singoli originatori può avere condizioni proprie.
Questo atlante usa il prodotto composito pubblico, non scarica rilievi individuali.
