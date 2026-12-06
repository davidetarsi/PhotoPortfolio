import { describe, expect, it } from 'vitest';
import { texts } from './texts.config.js';
import { texts as textsIt } from './texts.it.js';

// Every key path of a texts object, e.g. 'admin.album.cover'.
function keyPaths(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === 'object' ? keyPaths(value, path) : [path];
  });
}

// This site builds texts.config.js on the Italian preset: it may add keys, never lose one.
describe('Italian preset', () => {
  it('every key of the preset is in the site texts', () => {
    expect(keyPaths(texts)).toEqual(expect.arrayContaining(keyPaths(textsIt)));
  });
});
