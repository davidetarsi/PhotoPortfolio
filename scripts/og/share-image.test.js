import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHARE_INPUT_FILES, checkShareImage, inputsHash, shareInputs } from './share-image.js';

async function fakeRepo() {
  const root = await mkdtemp(join(tmpdir(), 'og-'));
  for (const file of SHARE_INPUT_FILES) {
    await mkdir(join(root, file, '..'), { recursive: true });
    await writeFile(join(root, file), `contenuto di ${file}`);
  }
  return root;
}
const values = { name: 'Davide Tarsi', eyebrow: 'Atlante' };

describe('share image signature', () => {
  it('covers the chart, the share card and the title words', () => {
    expect(SHARE_INPUT_FILES).toEqual(
      expect.arrayContaining([
        'custom/photography/geo/generated/open-sea.json',
        'custom/photography/geo/generated/islands.json',
        'custom/photography/og/ShareCard.jsx',
        'custom/photography/og/share-card.css',
        'custom/photography/AtlasArtwork.jsx',
        'custom/photography/paper/torn.js',
        // The chart's own styles: the share card is drawn with them (share-entry.jsx).
        'custom/photography/photo-atlas.css',
      ]),
    );
  });

  it('is the same for the same inputs and changes with the name or the chart, not the bio', async () => {
    const root = await fakeRepo();
    const base = inputsHash(await shareInputs(root, values));
    expect(inputsHash(await shareInputs(root, values))).toBe(base);
    expect(inputsHash(await shareInputs(root, { ...values, name: 'Altro' }))).not.toBe(base);
    expect(inputsHash(await shareInputs(root, { ...values, bio: 'Altra bio' }))).toBe(base);
    await writeFile(join(root, 'custom/photography/geo/generated/open-sea.json'), 'carta nuova');
    expect(inputsHash(await shareInputs(root, values))).not.toBe(base);
  });
});

describe('checkShareImage', () => {
  it('stops with the command to run when the image is stale or missing', () => {
    const stale = { ok: false, message: 'Anteprima di condivisione non aggiornata: npm run og:build.' };
    expect(checkShareImage({ stored: { inputsHash: 'old' }, current: 'new', imageExists: true })).toEqual(
      stale,
    );
    expect(checkShareImage({ stored: null, current: 'new', imageExists: true })).toEqual(stale);
    expect(checkShareImage({ stored: { inputsHash: 'new' }, current: 'new', imageExists: false })).toEqual(
      stale,
    );
  });

  it('passes when the signature matches and the image is there', () => {
    expect(checkShareImage({ stored: { inputsHash: 'same' }, current: 'same', imageExists: true })).toEqual({
      ok: true,
      message: 'Anteprima di condivisione aggiornata.',
    });
  });
});
