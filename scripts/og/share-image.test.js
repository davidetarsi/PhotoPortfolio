import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHARE_IMAGES, checkShareImage, inputsHash, shareInputs } from './share-image.js';

const [chart, board] = SHARE_IMAGES;

async function fakeRepo() {
  const root = await mkdtemp(join(tmpdir(), 'og-'));
  for (const file of chart.files) {
    await mkdir(join(root, file, '..'), { recursive: true });
    await writeFile(join(root, file), `contenuto di ${file}`);
  }
  return root;
}
const values = { name: 'Davide Tarsi', eyebrow: 'Atlante' };

describe('share image signature', () => {
  it('covers the chart, the share card and the title words', () => {
    expect(chart.files).toEqual(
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

  it('has a picture for the chart and one for the board, each with its own signature', () => {
    expect(SHARE_IMAGES.map(({ image }) => image)).toEqual([
      'public/og/carta-nautica.jpg',
      'public/og/scheda-software.jpg',
    ]);
    expect(board.signature).not.toBe(chart.signature);
    expect(board.files).toEqual(
      expect.arrayContaining([
        'custom/software/board/generated/board-desktop.svg',
        'custom/software/board/board.css',
        'custom/software/og/ShareCard.jsx',
        'custom/design-system/themes.css',
      ]),
    );
    expect(board.files.filter(file => file.startsWith('custom/photography/'))).toEqual([]);
  });

  it('is the same for the same inputs and changes with the name or the chart, not the bio', async () => {
    const root = await fakeRepo();
    const base = inputsHash(await shareInputs(root, chart.files, values));
    expect(inputsHash(await shareInputs(root, chart.files, values))).toBe(base);
    expect(inputsHash(await shareInputs(root, chart.files, { ...values, name: 'Altro' }))).not.toBe(base);
    expect(inputsHash(await shareInputs(root, chart.files, { ...values, bio: 'Altra bio' }))).toBe(base);
    await writeFile(join(root, 'custom/photography/geo/generated/open-sea.json'), 'carta nuova');
    expect(inputsHash(await shareInputs(root, chart.files, values))).not.toBe(base);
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
