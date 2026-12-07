#!/usr/bin/env node
/**
 * Writes custom/photography/geo/generated/islands.json from scripts/maps/islands.js.
 *   npm run islands:build   writes it
 *   npm run islands:check   fails when the saved file is not what the generator gives
 */
import { readFile, writeFile } from 'node:fs/promises';
import { generateIslands } from './islands.js';
import { readVerifiedGeoJson } from './source-provenance.js';

const SOURCE = new URL('./data/ne_10m_land.geojson.gz', import.meta.url);
const TARGET = new URL('../../custom/photography/geo/generated/islands.json', import.meta.url);

const MANIFEST = new URL('./data/source.json', import.meta.url);
const { files } = JSON.parse(await readFile(MANIFEST, 'utf8'));
const { sha256 } = files.find(file => file.fileName === 'ne_10m_land.geojson.gz');
const naturalEarthLand = await readVerifiedGeoJson(SOURCE, sha256);
const text = `${JSON.stringify(generateIslands({ naturalEarthLand }))}\n`;

if (process.argv.includes('--check')) {
  const saved = await readFile(TARGET, 'utf8').catch(() => '');
  if (saved !== text) {
    console.error('Isole non aggiornate: npm run islands:build.');
    process.exitCode = 1;
  } else console.log('Isole aggiornate.');
} else {
  await writeFile(TARGET, text);
  console.log(`Scritto islands.json (${text.length} byte).`);
}
