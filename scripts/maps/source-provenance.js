import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

export const MAX_DECOMPRESSED_BYTES = 50 * 1024 * 1024;

export function verifySource(bytes, sha256) {
  if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array))
    throw new TypeError('source bytes must be a Buffer or Uint8Array');
  if (typeof sha256 !== 'string' || !/^[a-f\d]{64}$/i.test(sha256))
    throw new TypeError('SHA-256 must be 64 hexadecimal characters');
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual.toLowerCase() !== sha256.toLowerCase())
    throw new Error(`SHA-256 mismatch: expected ${sha256}, received ${actual}`);
}

async function readGzipBounded(file, maxBytes = MAX_DECOMPRESSED_BYTES) {
  const chunks = [];
  let total = 0;
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      total += chunk.length;
      if (total > maxBytes) {
        callback(new Error(`decompressed input exceeds ${maxBytes} byte limit`));
        return;
      }
      chunks.push(chunk);
      callback();
    },
  });
  await pipeline(createReadStream(file), createGunzip(), sink);
  return Buffer.concat(chunks, total);
}

function isPosition(value) {
  return Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number';
}

function validateCoordinates(value) {
  if (isPosition(value)) {
    if (!value.every(Number.isFinite)) throw new Error('GeoJSON coordinate contains a non-finite value');
    return;
  }
  if (!Array.isArray(value)) throw new Error('GeoJSON coordinates have an invalid structure');
  for (const child of value) validateCoordinates(child);
}

function validateFeatureCollection(document) {
  if (!document || document.type !== 'FeatureCollection' || !Array.isArray(document.features)) {
    throw new Error('GeoJSON must be a FeatureCollection');
  }
  for (const feature of document.features) {
    if (!feature || feature.type !== 'Feature' || !('geometry' in feature))
      throw new Error('FeatureCollection contains an invalid feature');
    const geometry = feature.geometry;
    if (geometry === null) continue;
    if (!geometry || typeof geometry.type !== 'string' || !('coordinates' in geometry))
      throw new Error('FeatureCollection contains an invalid geometry');
    validateCoordinates(geometry.coordinates);
  }
  return document;
}

export async function readVerifiedGeoJson(file, sha256) {
  const bytes = await readGzipBounded(file);
  verifySource(bytes, sha256);
  let document;
  try {
    document = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    throw new Error('GeoJSON is not valid JSON', { cause: error });
  }
  return validateFeatureCollection(document);
}

export { readGzipBounded };
