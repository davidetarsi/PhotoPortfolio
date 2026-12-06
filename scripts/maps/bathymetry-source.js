import { readFile } from 'node:fs/promises';
import { readGzipBounded, verifySource } from './source-provenance.js';

const MAX_SAMPLES = 250_000;

function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else field += char;
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field');
  fields.push(field);
  return fields;
}

function parseFinite(value, label) {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} must be finite`);
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label} must be finite`);
  return number;
}

function assertRegular(values, name) {
  if (values.length < 2) throw new Error(`${name} axis requires at least two coordinates`);
  const step = values[1] - values[0];
  if (!Number.isFinite(step) || step <= 0) throw new Error(`${name} axis must be strictly increasing`);
  for (let index = 2; index < values.length; index += 1) {
    if (Math.abs(values[index] - values[index - 1] - step) > 1e-8)
      throw new Error(`${name} axis spacing must be regular`);
  }
}

export function parseBathymetryCsv(csv, { datum, units, maxSamples = MAX_SAMPLES } = {}) {
  if (datum !== 'LAT') throw new Error('bathymetry datum must be LAT');
  if (units !== 'm') throw new Error('bathymetry units must be m');
  if (!Number.isSafeInteger(maxSamples) || maxSamples <= 0 || maxSamples > MAX_SAMPLES)
    throw new Error('sample limit must be between 1 and 250000');
  if (typeof csv !== 'string') throw new TypeError('CSV input must be a string');
  const lines = csv
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .filter(line => line.length > 0);
  if (lines.length < 5) throw new Error('CSV must contain headers and at least four samples');
  const header = parseCsvLine(lines[0]).map(value => value.trim().toLowerCase());
  const unitsRow = parseCsvLine(lines[1]).map(value => value.trim().toLowerCase());
  const latitudeIndex = header.indexOf('latitude');
  const longitudeIndex = header.indexOf('longitude');
  const elevationIndex = header.indexOf('elevation');
  if ([latitudeIndex, longitudeIndex, elevationIndex].some(index => index < 0))
    throw new Error('CSV header must name latitude, longitude and elevation');
  if (
    unitsRow[latitudeIndex] !== 'degrees_north' ||
    unitsRow[longitudeIndex] !== 'degrees_east' ||
    unitsRow[elevationIndex] !== 'm'
  ) {
    throw new Error('CSV axis/elevation units do not match degrees_north, degrees_east and m');
  }

  const records = [];
  const latitudes = new Set();
  const longitudes = new Set();
  for (const line of lines.slice(2)) {
    const fields = parseCsvLine(line);
    if (fields.length !== header.length) throw new Error('CSV row does not match its header');
    const latitude = parseFinite(fields[latitudeIndex], 'latitude');
    const longitude = parseFinite(fields[longitudeIndex], 'longitude');
    const rawElevation = fields[elevationIndex].trim();
    const elevation = /^nan$/i.test(rawElevation) ? null : parseFinite(rawElevation, 'elevation');
    latitudes.add(latitude);
    longitudes.add(longitude);
    records.push({ latitude, longitude, elevation });
  }

  const longitudeAxis = [...longitudes].sort((a, b) => a - b);
  const latitudeAxis = [...latitudes].sort((a, b) => b - a);
  if (longitudeAxis.length * latitudeAxis.length > maxSamples)
    throw new Error(`sample limit exceeded (maximum ${maxSamples})`);
  if (records.length !== longitudeAxis.length * latitudeAxis.length)
    throw new Error('grid is incomplete or contains duplicate cells');
  assertRegular(longitudeAxis, 'longitude');
  assertRegular([...latitudeAxis].reverse(), 'latitude');

  const longitudeIndexByValue = new Map(longitudeAxis.map((value, index) => [value, index]));
  const latitudeIndexByValue = new Map(latitudeAxis.map((value, index) => [value, index]));
  const elevation = Array(records.length).fill(null);
  const seen = new Set();
  for (const record of records) {
    const row = latitudeIndexByValue.get(record.latitude);
    const column = longitudeIndexByValue.get(record.longitude);
    const index = row * longitudeAxis.length + column;
    if (seen.has(index)) throw new Error('CSV contains duplicate grid cells');
    seen.add(index);
    elevation[index] = record.elevation;
  }
  if (seen.size !== elevation.length) throw new Error('grid is incomplete');
  return {
    columns: longitudeAxis.length,
    rows: latitudeAxis.length,
    longitudes: longitudeAxis,
    latitudes: latitudeAxis,
    elevation,
    datum: 'LAT',
    units: 'm',
  };
}

export function validateBathymetryGrid(grid) {
  if (!grid || grid.datum !== 'LAT' || grid.units !== 'm') throw new Error('grid datum or units are invalid');
  if (
    !Number.isSafeInteger(grid.columns) ||
    !Number.isSafeInteger(grid.rows) ||
    grid.columns < 2 ||
    grid.rows < 2 ||
    grid.columns * grid.rows > MAX_SAMPLES
  )
    throw new Error('grid dimensions are invalid or exceed the 250000 sample limit');
  if (
    !Array.isArray(grid.longitudes) ||
    grid.longitudes.length !== grid.columns ||
    !Array.isArray(grid.latitudes) ||
    grid.latitudes.length !== grid.rows ||
    !Array.isArray(grid.elevation) ||
    grid.elevation.length !== grid.columns * grid.rows
  )
    throw new Error('grid dimensions do not match axis/sample arrays');
  if (![...grid.longitudes, ...grid.latitudes].every(Number.isFinite))
    throw new Error('grid axes must contain finite coordinates');
  if (!grid.longitudes.every((value, index, values) => index === 0 || value > values[index - 1]))
    throw new Error('longitude axis must be increasing');
  if (!grid.latitudes.every((value, index, values) => index === 0 || value < values[index - 1]))
    throw new Error('latitude axis must be decreasing');
  assertRegular(grid.longitudes, 'longitude');
  assertRegular([...grid.latitudes].reverse(), 'latitude');
  if (!grid.elevation.every(value => value === null || (typeof value === 'number' && Number.isFinite(value))))
    throw new Error('grid elevations must be finite numbers or null');
  return grid;
}

export async function readVerifiedBathymetry(file, sha256) {
  const bytes = await readGzipBounded(file);
  verifySource(bytes, sha256);
  let grid;
  try {
    grid = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    throw new Error('bathymetry grid is not valid JSON', { cause: error });
  }
  return validateBathymetryGrid(grid);
}

export async function readBathymetryCsvFile(file, sha256, options) {
  const bytes = await readFile(file);
  verifySource(bytes, sha256);
  return parseBathymetryCsv(bytes.toString('utf8'), options);
}
