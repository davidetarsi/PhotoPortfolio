import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { albumComposition } from '../data/photography-layout.config.js';
import { MASONRY_ROW } from './catalog/useMasonryRows.js';

const css = readFileSync(resolve(process.cwd(), 'custom/photography/photo-atlas.css'), 'utf8');
const albumCss = readFileSync(resolve(process.cwd(), 'custom/photography/album/album-overlay.css'), 'utf8');
const dialogCss = readFileSync(resolve(process.cwd(), 'custom/ui/personal-dialog.css'), 'utf8');

describe('PhotoAtlas responsive CSS guards', () => {
  it('draws compact prints, cover and title only, on the screens the layout treats as compact', () => {
    const start = css.indexOf(`@media ${albumComposition.compactQuery} {`);
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, css.indexOf('\n}\n', start));
    expect(block).toMatch(/--atlas-print-width:\s*8\.5rem/);
    expect(block).toMatch(/\.photo-atlas__album-description\s*\{[^}]*display:\s*none/s);
    expect(block).toContain('.photo-atlas__layout-probes');
  });

  it('keeps the chart one small viewport high, so it does not grow and shrink with the phone address bar', () => {
    const rule = selector => css.match(new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
    for (const selector of ['.photo-atlas__chart', '.photo-atlas__chart-stage']) {
      expect(rule(selector)).toMatch(/min-block-size:\s*100vh;[^}]*min-block-size:\s*100svh;/s);
      expect(rule(selector)).not.toContain('dvh');
    }
    expect(css).toMatch(/\.photo-atlas__chart\s*\{[^}]*display:\s*grid;/s);
    expect(css).toMatch(
      /\.photo-atlas__chart-stage\s*\{[^}]*grid-template-rows:\s*auto minmax\(0,\s*1fr\) auto auto;/s,
    );
    expect(css).toMatch(/\.photo-atlas__routes\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0/s);
    expect(css).toMatch(/\.photo-atlas__routes \.photo-atlas__marker\s*\{[^}]*position:\s*absolute/s);
  });

  it('shows every cover whole: no fixed shape and no crop, only a height limit', () => {
    const rules = [...css.matchAll(/([^{}]*\.photo-atlas__cover\s*)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, , body] of rules) {
      expect(body).not.toMatch(/aspect-ratio:\s*[\d.]/);
      expect(body).not.toMatch(/object-fit:\s*cover/);
    }
    expect(css).toMatch(/\.photo-atlas__cover\s*\{[^}]*height:\s*auto;[^}]*max-height:/s);
    // Known size: the box takes the photo's shape before the image arrives.
    expect(css).toMatch(/\.photo-atlas__cover\[data-sized\]\s*\{[^}]*aspect-ratio:\s*var\(--cover-ratio\)/s);
  });

  it('narrows a print with a known cover to the photo, on the chart and on the probes the layout measures', () => {
    expect(css).toMatch(
      /:is\(\.photo-atlas__routes,\s*\.photo-atlas__layout-probes\)\s*\.photo-atlas__marker\[data-cover-sized\]\s*\{[^}]*width:\s*calc\([^}]*var\(--cover-max-height\)\s*\*\s*var\(--cover-ratio\)[^}]*2 \* var\(--print-pad\)/s,
    );
    expect(css).toMatch(/\.photo-atlas__print-link\s*\{[^}]*padding:\s*var\(--print-pad\)/s);
  });

  it('lets each cover fill its column in the list, so its margin is the same on every side', () => {
    expect(css).toMatch(
      /\.photo-atlas__catalog-list \.photo-atlas__cover\[data-sized\]\s*\{[^}]*width:\s*100%;[^}]*max-height:\s*none/s,
    );
  });

  it('keeps "Fonti" in the site footer a 44px target, with the spacing of the footer it is part of', () => {
    const rules = [...css.matchAll(/\.site-footer [^{]*\{([^}]*)\}/g)].map(([, body]) => body);
    expect(rules.length).toBeGreaterThan(0);
    for (const body of rules) expect(body).not.toContain('--personal-');
    expect(css).toMatch(/\.site-footer \.photo-atlas__attribution summary\s*\{[^}]*min-height:\s*2\.75rem/s);
  });

  it('lists the albums two by two on phones', () => {
    const start = css.indexOf('@media (max-width: 600px) {');
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, css.indexOf('\n}\n', start));
    expect(block).toMatch(/\.photo-atlas__catalog-list\s*\{[^}]*grid-template-columns:\s*repeat\(2,/s);
  });

  it('stacks the albums like Keep once their heights are measured, rows as thin as the hook expects', () => {
    expect(css).toMatch(
      new RegExp(
        `\\.photo-atlas__catalog-list\\[data-masonry\\]\\s*\\{[^}]*grid-auto-rows:\\s*${MASONRY_ROW}px;[^}]*row-gap:\\s*0`,
        's',
      ),
    );
    // The vertical gap moves inside each album, so it counts in the measured height.
    expect(css).toMatch(
      /\.photo-atlas__catalog-list\[data-masonry\] li\s*\{[^}]*padding-bottom:\s*var\(--catalog-row-gap\)/s,
    );
  });

  it('keeps the complete catalogue in normal page flow with one uncapped list', () => {
    expect(css).toMatch(/\.photo-atlas__catalog\s*\{[^}]*min-width:\s*0/s);
    expect(css).toMatch(
      /\.photo-atlas__catalog-list\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/s,
    );
    // A fixed count: with few albums, auto-fit stretched each one over half the screen.
    expect(css).not.toMatch(/\.photo-atlas__catalog-list\s*\{[^}]*auto-fit/s);
    expect(css).toMatch(
      /@media \(max-width: 1000px\)\s*\{\s*\.photo-atlas__catalog-list\s*\{[^}]*grid-template-columns:\s*repeat\(3,/s,
    );
    expect(css).not.toMatch(/\.photo-atlas__catalog\s*\{[^}]*(?:max-height|overflow-y:\s*auto)/s);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('keeps the chart footer and menu dialog controls usable at short heights', () => {
    expect(css).toMatch(/\.photo-atlas__chart-footer\s*\{[^}]*grid-row:\s*4/s);
    expect(css).toMatch(
      /\.personal-dialog#photo-atlas-menu\s*\{[^}]*max-height:\s*min\(85vh,\s*48rem\);[^}]*max-height:\s*min\(85dvh,\s*48rem\);[^}]*overflow-y:\s*auto/s,
    );
    expect(css).toMatch(/\.photo-atlas__print-link:focus-visible\s*\{[^}]*outline:\s*3px/s);
  });

  it('draws the compass menu as a sheet of paper that unfolds along its crease', () => {
    const menu = css.match(/\.personal-dialog#photo-atlas-menu\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(menu).toMatch(/background:\s*transparent/);
    expect(menu).toMatch(/filter:\s*drop-shadow\(/);
    expect(menu).toMatch(/animation:\s*menu-rise/);
    expect(css).toMatch(
      /#photo-atlas-menu \[data-fold='flap'\]\s*\{[^}]*transform-origin:\s*50% var\(--fold-origin/s,
    );
    expect(css).toMatch(/#photo-atlas-menu \[data-fold='flap'\]\s*\{[^}]*animation:\s*menu-unfold/s);
    expect(css).toMatch(
      /#photo-atlas-menu\[data-closing\] \[data-fold='flap'\]\s*\{[^}]*animation:\s*menu-refold/s,
    );
    expect(css).toMatch(/@keyframes menu-unfold/);
  });

  it('opens and closes the menu without movement for whoever asked for less motion', () => {
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/#photo-atlas-menu[^{]*\{[^}]*animation:\s*none/s);
  });

  it('keeps the album X icon-only, unboxed, at least 44px, and visibly focused', () => {
    // The size is the touch-target token, which the design-system test pins at 44px.
    expect(dialogCss).toMatch(
      /\.personal-dialog__close\s*\{[^}]*min-width:\s*var\(--personal-target\);[^}]*min-height:\s*var\(--personal-target\)/s,
    );
    expect(dialogCss).toMatch(/\.personal-dialog__close:focus-visible\s*\{[^}]*outline:\s*2px/s);
    expect(albumCss).toMatch(
      /\.personal-dialog#photo-atlas-album \.personal-dialog__close\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent/s,
    );
  });
});

describe('torn paper prints on the chart', () => {
  it('writes album titles by hand and lets long titles wrap inside the sheet', () => {
    expect(css).toMatch(
      /:is\(\.photo-atlas__routes,\s*\.photo-atlas__layout-probes[^)]*\)\s*\.photo-atlas__album-title\s*\{[^}]*font:[^}]*var\(--personal-font-hand\)/s,
    );
    expect(css).toMatch(/\.photo-atlas__album-title\s*\{[^}]*overflow-wrap:\s*anywhere/s);
  });

  it('tilts the sheet and shades it, so the torn edge keeps its shadow', () => {
    expect(css).toMatch(/\.photo-atlas__sheet\s*\{[^}]*rotate:\s*var\(--print-tilt/s);
    expect(css).toMatch(/\.photo-atlas__sheet\s*\{[^}]*filter:\s*drop-shadow\(/s);
    expect(css).toMatch(/\.photo-atlas__paper\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0/s);
  });

  it('lays the catalogue albums as sheets of the chart, torn and taped, but upright', () => {
    expect(css).not.toMatch(
      /\.photo-atlas__catalog-list\s*:is\(\.photo-atlas__tape,\s*\.photo-atlas__paper\)/,
    );
    expect(css).toMatch(/\.photo-atlas__catalog-list\s*\.photo-atlas__sheet\s*\{[^}]*rotate:\s*none/s);
    expect(css).not.toMatch(/\.photo-atlas__catalog-list\s*\.photo-atlas__sheet\s*\{[^}]*filter:\s*none/s);
    // The card's own frame gives way to the paper, and the title is written by hand.
    expect(css).toMatch(
      /:is\([^)]*\.photo-atlas__catalog-list[^)]*\)\s*\.photo-atlas__marker\s*\{[^}]*border-color:\s*transparent/s,
    );
    expect(css).toMatch(
      /:is\([^)]*\.photo-atlas__catalog-list[^)]*\)\s*\.photo-atlas__album-title\s*\{[^}]*--personal-font-hand/s,
    );
  });
});

describe('title block and compass rose', () => {
  it('draws the compass bigger than the old 4.25rem', () => {
    expect(css).toMatch(
      /\.photo-atlas__compass-artwork\s*\{[^}]*width:\s*clamp\(\s*5\.5rem,[^)]*,\s*8rem\)/s,
    );
  });

  it('gives the title block no box border: the paper edge is its border', () => {
    const rule = css.match(/\.photo-atlas__chart-heading\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).not.toMatch(/border:\s*1px/);
    expect(rule).toMatch(/filter:\s*drop-shadow\(/);
  });
});

it('sizes the prints on the chart with the chart, so the five islands fit on smaller screens', () => {
  const base = css.match(/(^|\n)\.photo-atlas \{[^}]*\}/)[0];
  expect(base).toContain('--atlas-print-width: clamp(10rem, 15vw, 17rem);');
});

it('draws the islands in style A, with the chart tokens, and no more pencil circles', () => {
  expect(css).toMatch(
    /\.photo-atlas__island-land \{[^}]*fill: var\(--personal-chart-land\);[^}]*stroke: var\(--personal-chart-coast\);/,
  );
  expect(css).toMatch(/\.photo-atlas__island-shallow \{[^}]*stroke: var\(--personal-chart-sea-1\);/);
  expect(css).not.toContain('data-route-circle');
  expect(css).not.toContain('photo-atlas__route-dot');
});

describe('entrance of the chart, sequence C (Davide, 14/12/2026)', () => {
  const delay = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return css.match(
      new RegExp(`${escaped}\\s*\\{[^}]*?(?:animation-delay:\\s*|\\s)(\\d*\\.?\\d+)s\\s*(?:backwards)?;`),
    )?.[1];
  };
  it('lays the title block down with the sea, so the islands are never alone on the chart', () => {
    expect(css).toMatch(
      /\.photo-atlas\[data-entrance\] \.photo-atlas__intro\s*\{[^}]*animation:\s*photo-atlas-lay-flat 0\.6s [^;]*\s0s backwards/,
    );
  });
  it('lays the prints right after it, and ends with the rose within about two seconds', () => {
    expect(
      delay('.photo-atlas[data-entrance] .photo-atlas__routes > :nth-child(1) .photo-atlas__sheet'),
    ).toBe('0.1');
    expect(
      delay('.photo-atlas[data-entrance] .photo-atlas__routes > :nth-child(n + 5) .photo-atlas__sheet'),
    ).toBe('0.58');
    expect(css).toMatch(
      /\[data-route-pen\]\s*\{[^}]*animation:\s*photo-atlas-draw 1\.1s [^;]*\s0\.6s backwards/,
    );
    expect(css).toMatch(
      /\.photo-atlas__chart-footer\s*\{[^}]*animation:\s*photo-atlas-appear 0\.7s ease 1\.3s backwards/,
    );
  });
});
