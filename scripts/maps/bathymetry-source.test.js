import { gzipSync } from 'node:zlib';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { parseBathymetryCsv, readVerifiedBathymetry } from './bathymetry-source.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

it('conserva segno e NoData senza scambiare gli assi', () => {
  const csv =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,12,-10\n42,13,NaN\n43,12,-50\n43,13,5\n';
  const grid = parseBathymetryCsv(csv, { datum: 'LAT', units: 'm' });
  expect(grid.longitudes).toEqual([12, 13]);
  expect(grid.latitudes).toEqual([43, 42]);
  expect(grid.elevation).toEqual([-50, 5, -10, null]);
});

it('ordina righe sparse ma rifiuta celle duplicate o mancanti', () => {
  const csv =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,13,-20\n43,12,-30\n42,12,-10\n43,13,-40\n';
  expect(parseBathymetryCsv(csv, { datum: 'LAT', units: 'm' }).elevation).toEqual([-30, -40, -10, -20]);
  expect(() =>
    parseBathymetryCsv(csv.replace('43,13,-40', '42,12,-40'), { datum: 'LAT', units: 'm' }),
  ).toThrow(/duplicate/);
  expect(() => parseBathymetryCsv(csv.replace('43,13,-40', ''), { datum: 'LAT', units: 'm' })).toThrow(
    /incomplete/,
  );
});

it('rifiuta datum, unità, passo irregolare e griglie oltre il budget', () => {
  const csv =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,12,-10\n42,13,-20\n43,12,-30\n43,13,-40\n';
  expect(() => parseBathymetryCsv(csv, { datum: 'MSL', units: 'm' })).toThrow(/datum/);
  expect(() => parseBathymetryCsv(csv, { datum: 'LAT', units: 'cm' })).toThrow(/units/);
  const threeColumns =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,12,-10\n42,13,-20\n42,14,-30\n43,12,-40\n43,13,-50\n43,14,-60\n';
  expect(() =>
    parseBathymetryCsv(threeColumns.replaceAll(',13,', ',13.2,'), { datum: 'LAT', units: 'm' }),
  ).toThrow(/regular/);
  expect(() => parseBathymetryCsv(csv, { datum: 'LAT', units: 'm', maxSamples: 3 })).toThrow(
    /250000|sample limit/,
  );
});

it('serializza NoData come null e legge solo griglie normalizzate verificate', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'atlas-grid-test-'));
  try {
    const grid = {
      columns: 2,
      rows: 2,
      longitudes: [12, 13],
      latitudes: [43, 42],
      elevation: [-50, 5, -10, null],
      datum: 'LAT',
      units: 'm',
    };
    const bytes = Buffer.from(JSON.stringify(grid));
    const file = join(directory, 'grid.json.gz');
    await writeFile(file, gzipSync(bytes));
    await expect(readVerifiedBathymetry(file, hash(bytes))).resolves.toEqual(grid);
    await expect(readVerifiedBathymetry(file, '0'.repeat(64))).rejects.toThrow(/SHA-256/);
    const invalid = Buffer.from(
      '{"columns":2,"rows":2,"longitudes":[12,13],"latitudes":[43,42],"elevation":[-50,5,NaN,null],"datum":"LAT","units":"m"}',
    );
    await writeFile(file, gzipSync(invalid));
    await expect(readVerifiedBathymetry(file, hash(invalid))).rejects.toThrow(/JSON/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('restituisce numeri positivi e zero senza reinterpretarli come fondale', () => {
  const csv =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,12,0\n42,13,5\n43,12,-5\n43,13,-10\n';
  expect(parseBathymetryCsv(csv, { datum: 'LAT', units: 'm' }).elevation).toEqual([-5, -10, 0, 5]);
});

it('rifiuta celle vuote invece di trasformarle in coordinate o profondità zero', () => {
  const csv =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n42,12,-10\n42,13,\n43,12,-30\n43,13,-40\n';
  expect(() => parseBathymetryCsv(csv, { datum: 'LAT', units: 'm' })).toThrow(/finite/);
});
