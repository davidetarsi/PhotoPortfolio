#!/usr/bin/env node
/**
 * The photography chart's open sea (design "isole degli album", 07/12/2026): the frame and the
 * grid of the old chart (atlas-map.config.js), no land and no coordinates, invented depths. Written to
 * custom/photography/geo/generated/open-sea.json.
 *   npm run sea:build   writes it
 *   npm run sea:check   fails when the saved file is not what this script gives
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { geoMercator, geoPath } from 'd3-geo';
import { atlasMapConfig } from '../../custom/data/atlas-map.config.js';
import { createAtlasFrame } from '../../custom/photography/geo/projection.js';

const SPACING = 90;

function random(seed) {
  let state = seed % 2147483647 || 1;
  return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * The frame and the grid of the old chart, from its config: the meridians and parallels every
 * `gridStep` degrees, projected as the chart always was (Mercator, clipped to the frame).
 * @param {{bounds: number[], width?: number, gridStep?: number}} config - atlas-map.config.js
 * @returns {{frame: object, gridPaths: string[]}}
 */
export function chartGrid(config) {
  const frame = createAtlasFrame(config.bounds, config.width ?? 1200);
  const projection = geoMercator()
    .scale(frame.scale)
    .translate([-frame.westRad * frame.scale, frame.northMercator * frame.scale])
    .clipExtent([
      [0, 0],
      [frame.width, frame.height],
    ])
    .precision(0.5);
  const path = geoPath(projection).digits(3);
  const step = config.gridStep ?? 0.5;
  const [west, south, east, north] = frame.bounds;
  const line = coordinates => path({ type: 'LineString', coordinates });
  const gridPaths = [];
  for (let longitude = Math.ceil(west / step) * step; longitude <= east + 1e-8; longitude += step)
    gridPaths.push(
      line([
        [longitude, south - 0.01],
        [longitude, north + 0.01],
      ]),
    );
  for (let latitude = Math.ceil(south / step) * step; latitude <= north + 1e-8; latitude += step)
    gridPaths.push(
      line([
        [west - 0.01, latitude],
        [east + 0.01, latitude],
      ]),
    );
  return { frame, gridPaths: gridPaths.filter(Boolean) };
}

/**
 * @param {{frame: object, gridPaths: string[]}} chart - The old chart: its frame and grid stay,
 *   so zoom, focus and the scale in miles do not move.
 * @returns {object} An atlas geometry (custom/photography/geo/schema.js).
 */
export function buildOpenSea({ frame, gridPaths }) {
  const { width, height } = frame;
  const rand = random(4241);
  const soundings = [];
  for (let y = SPACING / 2; y < height; y += SPACING) {
    for (let x = SPACING / 2; x < width; x += SPACING) {
      const sx = Math.round((x + (rand() - 0.5) * 50) * 10) / 10;
      const sy = Math.round((y + (rand() - 0.5) * 50) * 10) / 10;
      // A slow swell of the sea floor, and a little noise.
      const depth = 1000 + 380 * Math.sin(sx / 300) + 180 * Math.cos(sy / 260) + (rand() - 0.5) * 60;
      soundings.push({ x: sx, y: sy, depth: Math.round(Math.min(1600, Math.max(400, depth))) });
    }
  }
  return {
    schemaVersion: 1,
    frame,
    landPaths: [],
    coastPaths: [],
    gridPaths,
    gridLabels: [],
    isobates: [],
    depthBands: [],
    validWaterPaths: [`M0,0L${width},0L${width},${height}L0,${height}Z`],
    depthLabels: [],
    soundings,
    attribution: {
      land: 'Isole inventate; tre forme riprese da Natural Earth (pubblico dominio).',
      bathymetry: 'Carta e profondità inventate, non per la navigazione.',
      stride: 0,
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const TARGET = new URL('../../custom/photography/geo/generated/open-sea.json', import.meta.url);
  const text = `${JSON.stringify(buildOpenSea(chartGrid(atlasMapConfig)))}\n`;
  if (process.argv.includes('--check')) {
    if ((await readFile(TARGET, 'utf8').catch(() => '')) !== text) {
      console.error('Mare aperto non aggiornato: npm run sea:build.');
      process.exitCode = 1;
    } else console.log('Mare aperto aggiornato.');
  } else {
    await writeFile(TARGET, text);
    console.log(`Scritto open-sea.json (${text.length} byte).`);
  }
}
