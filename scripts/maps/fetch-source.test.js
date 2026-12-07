import { mkdtemp, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { acquireAtlasSources, downloadFilesAtomically, inspectEmodnetMetadata } from './fetch-source.js';

function emodnetMetadata({
  latitudeUnits = 'degrees_north',
  elevationUnits = 'm',
  elevationName = 'Elevation relative to Lowest Astronomical Tide datum',
  dimensions = 'latitude, longitude',
  latitudeRange = '15,89.99',
  spacing = '0.0010416666667',
} = {}) {
  return {
    table: {
      rows: [
        ['attribute', 'NC_GLOBAL', 'geospatial_lat_resolution', 'double', spacing],
        ['attribute', 'NC_GLOBAL', 'geospatial_lon_resolution', 'double', spacing],
        [
          'dimension',
          'latitude',
          '',
          'double',
          `nValues=72000, evenlySpaced=true, averageSpacing=${spacing}`,
        ],
        [
          'dimension',
          'longitude',
          '',
          'double',
          `nValues=75840, evenlySpaced=true, averageSpacing=${spacing}`,
        ],
        ['attribute', 'latitude', 'long_name', 'String', 'Latitude'],
        ['attribute', 'latitude', 'units', 'String', latitudeUnits],
        ['attribute', 'latitude', 'axis', 'String', 'Y'],
        ['attribute', 'latitude', 'actual_range', 'double', latitudeRange],
        ['attribute', 'longitude', 'long_name', 'String', 'Longitude'],
        ['attribute', 'longitude', 'units', 'String', 'degrees_east'],
        ['attribute', 'longitude', 'axis', 'String', 'X'],
        ['attribute', 'longitude', 'actual_range', 'double', '-35,43'],
        ['variable', 'elevation', '', 'float', dimensions],
        ['attribute', 'elevation', 'long_name', 'String', elevationName],
        ['attribute', 'elevation', 'units', 'String', elevationUnits],
        ['attribute', 'elevation', 'comment', 'String', 'Negative values below reference level'],
      ],
    },
  };
}

it('conserva tutti gli input precedenti se un download del batch fallisce', async () => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-fetch-test-'));
  const destination = join(root, 'data');
  await import('node:fs/promises').then(({ mkdir }) => mkdir(destination));
  await writeFile(join(destination, 'previous.json'), 'previous data');
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce(new Response('new source'))
    .mockResolvedValueOnce(new Response('unavailable', { status: 503 }));

  try {
    await expect(
      downloadFilesAtomically({
        targetDirectory: destination,
        replace: true,
        fetchImpl,
        files: [
          { url: 'https://example.invalid/a', fileName: 'a.txt' },
          { url: 'https://example.invalid/b', fileName: 'b.txt' },
        ],
      }),
    ).rejects.toThrow(/HTTP 503/);
    await expect(readFile(join(destination, 'previous.json'), 'utf8')).resolves.toBe('previous data');
    await expect(readdir(destination)).resolves.toEqual(['previous.json']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('sostituisce gli input anche quando la cartella è scritta con la barra finale', async () => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-fetch-test-'));
  const destination = join(root, 'data');
  await import('node:fs/promises').then(({ mkdir }) => mkdir(destination));
  await writeFile(join(destination, 'previous.json'), 'previous data');
  try {
    await downloadFilesAtomically({
      targetDirectory: `${destination}/`,
      replace: true,
      fetchImpl: vi.fn().mockResolvedValueOnce(new Response('new source')),
      files: [{ url: 'https://example.invalid/a', fileName: 'a.txt' }],
    });
    await expect(readdir(destination)).resolves.toEqual(['a.txt']);
    await expect(readdir(root)).resolves.toEqual(['data']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('rifiuta input esistenti senza replace prima di fare richieste', async () => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-fetch-test-'));
  const destination = join(root, 'data');
  await import('node:fs/promises').then(({ mkdir }) => mkdir(destination));
  const fetchImpl = vi.fn();
  try {
    await expect(
      downloadFilesAtomically({
        targetDirectory: destination,
        fetchImpl,
        files: [{ url: 'https://example.invalid/a', fileName: 'a.txt' }],
      }),
    ).rejects.toThrow(/already exists/);
    expect(fetchImpl).not.toHaveBeenCalled();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('conserva il body del fallback arrayBuffer quando non esiste uno stream', async () => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-fetch-fallback-'));
  const destination = join(root, 'data');
  const body = Buffer.from('metadata body');
  const fetchImpl = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    body: null,
    arrayBuffer: async () => body,
  });
  try {
    await downloadFilesAtomically({
      targetDirectory: destination,
      fetchImpl,
      files: [{ url: 'https://example.invalid/meta', fileName: 'meta.json' }],
    });
    await expect(readFile(join(destination, 'meta.json'))).resolves.toEqual(body);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('deriva e valida assi, dimension order, risoluzione, unità e datum dai metadati', () => {
  const result = inspectEmodnetMetadata(emodnetMetadata());
  expect(result.dimensionOrder).toEqual(['latitude', 'longitude']);
  expect(result.datum).toBe('LAT');
  expect(result.axes.latitude.resolution).toBeCloseTo(1 / 960, 9);
  expect(result.axes.latitude.actualRange).toEqual([15, 89.99]);
  for (const invalid of [
    emodnetMetadata({ latitudeUnits: 'degrees_east' }),
    emodnetMetadata({ elevationUnits: 'cm' }),
    emodnetMetadata({ elevationName: 'Elevation relative to MSL' }),
    emodnetMetadata({ dimensions: 'longitude, latitude' }),
    emodnetMetadata({ latitudeRange: '45,89' }),
    emodnetMetadata({ spacing: '0' }),
  ])
    expect(() => inspectEmodnetMetadata(invalid)).toThrow();
});

it('non interroga la griglia se i metadati non confermano LAT', async () => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-metadata-gate-'));
  const featureCollection = JSON.stringify({ type: 'FeatureCollection', features: [] });
  const metadata = emodnetMetadata({ elevationName: 'Elevation relative to MSL datum' });
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce(new Response(featureCollection))
    .mockResolvedValueOnce(new Response(featureCollection))
    .mockResolvedValueOnce(new Response(JSON.stringify(metadata)));
  try {
    await expect(acquireAtlasSources({ directory: join(root, 'data'), fetchImpl })).rejects.toThrow(
      /LAT|Astronomical/,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(fetchImpl.mock.calls.some(([url]) => String(url).includes('.csv?'))).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('deriva query e risoluzione effettiva dai metadati e dalle coordinate CSV', async () => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-metadata-query-'));
  const featureCollection = JSON.stringify({ type: 'FeatureCollection', features: [] });
  const metadata = emodnetMetadata();
  const csv =
    'latitude,longitude,elevation\ndegrees_north,degrees_east,m\n41.490625,11.490625,-10\n41.490625,11.5,-20\n41.5,11.490625,-30\n41.5,11.5,NaN\n';
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce(new Response(featureCollection))
    .mockResolvedValueOnce(new Response(featureCollection))
    .mockResolvedValueOnce(new Response(JSON.stringify(metadata)))
    .mockResolvedValueOnce(new Response(csv));
  try {
    await acquireAtlasSources({
      directory: join(root, 'data'),
      fetchImpl,
      now: () => new Date('2026-10-07T00:00:00Z'),
    });
    expect(String(fetchImpl.mock.calls[3][0])).toContain(
      // The chart's bounds (atlas-map.config.js): stride 9 keeps the query under 250 000 points.
      'elevation[(41.4906250000):9:(46.0093750000)][(11.4906250000):9:(16.0093750000)]',
    );
    const manifest = JSON.parse(await readFile(join(root, 'data', 'source.json'), 'utf8'));
    expect(manifest.bathymetry.effectiveResolution.latitudeDegrees).toBeCloseTo(9 / 960, 8);
    expect(manifest.bathymetry.effectiveResolution.longitudeDegrees).toBeCloseTo(9 / 960, 8);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
