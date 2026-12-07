# Provenienza delle fonti della carta

Dal 07/12/2026 la carta di `/fotografia` è un foglio di rotta inventato (design
`docs/maintainers/superpowers/specs/2026-12-07-isole-album-design.md`): mare aperto,
nessuna terra vera, cinque isole fisse. La catena della carta vera dell'Adriatico
(EMODnet, coste Natural Earth, `atlas:source`, `atlas:build`, `atlas:check`) è stata
tolta; resta nella storia di git.

- `npm run sea:build` / `sea:check` generano `custom/photography/geo/generated/open-sea.json`
  da `custom/data/atlas-map.config.js` (cornice e griglia della carta di prima, così zoom e
  scala in miglia non cambiano) e da profondità inventate.
- `npm run islands:build` / `islands:check` generano `islands.json`. Le isole 1, 2 e
  l'isoletta sono inventate; le forme delle isole 3, 4 e 5 vengono da Natural Earth
  1:10m Land 5.1.1 (`scripts/maps/data/ne_10m_land.geojson.gz`), letto solo dopo il
  controllo dell'hash SHA-256 congelato in `scripts/maps/data/source.json`.

Natural Earth ([termini](https://www.naturalearthdata.com/about/terms-of-use/)) è di
pubblico dominio; attribuzione consigliata: "Made with Natural Earth." Le fonti della
pagina lo dicono, insieme al fatto che carta e profondità sono inventate e non servono
per navigare.
