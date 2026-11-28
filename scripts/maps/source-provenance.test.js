import { gzipSync } from 'node:zlib';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { readVerifiedGeoJson, verifySource } from './source-provenance.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

it('verifies SHA-256 over exact uncompressed bytes', () => {
  const bytes = Buffer.from('{"type":"FeatureCollection","features":[]}');
  expect(() => verifySource(bytes, hash(bytes))).not.toThrow();
  expect(() => verifySource(bytes, '0'.repeat(64))).toThrow(/SHA-256/);
});

it('reads a verified gzipped FeatureCollection and rejects truncated or invalid content', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'atlas-source-test-'));
  try {
    const bytes = Buffer.from('{"type":"FeatureCollection","features":[]}');
    const file = join(directory, 'valid.geojson.gz');
    await writeFile(file, gzipSync(bytes));
    await expect(readVerifiedGeoJson(file, hash(bytes))).resolves.toEqual({
      type: 'FeatureCollection',
      features: [],
    });

    const truncated = join(directory, 'truncated.geojson.gz');
    await writeFile(truncated, gzipSync(bytes).subarray(0, 8));
    await expect(readVerifiedGeoJson(truncated, hash(bytes))).rejects.toThrow();

    const invalid = Buffer.from('{"type":"Feature","geometry":null}');
    const invalidFile = join(directory, 'invalid.geojson.gz');
    await writeFile(invalidFile, gzipSync(invalid));
    await expect(readVerifiedGeoJson(invalidFile, hash(invalid))).rejects.toThrow(/FeatureCollection/);

    const badCoordinates = Buffer.from(
      '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Point","coordinates":[12,42,null]},"properties":{}}]}',
    );
    const badFile = join(directory, 'bad-coordinate.geojson.gz');
    await writeFile(badFile, gzipSync(badCoordinates));
    await expect(readVerifiedGeoJson(badFile, hash(badCoordinates))).rejects.toThrow(/coordinate/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('propaga gli errori di apertura del file gzip mancante', async () => {
  await expect(
    readVerifiedGeoJson('/definitely-missing-atlas-input.geojson.gz', '0'.repeat(64)),
  ).rejects.toThrow(/ENOENT/);
});
