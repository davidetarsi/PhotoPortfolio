import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'custom/photography/photo-atlas.css'), 'utf8');

describe('PhotoAtlas responsive CSS guards', () => {
  it('keeps album routes and prints in a normal one-column flow by default', () => {
    expect(css).toMatch(/\.photo-atlas__routes\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
    expect(css).toMatch(/\.photo-atlas__routes \.photo-atlas__marker\s*\{[^}]*position:\s*relative/);
    expect(css).toMatch(/\.photo-atlas__routes \.photo-atlas__marker\s*\{[^}]*width:\s*min\(100%,\s*20rem\)/);
    expect(css).not.toMatch(/\.photo-atlas__routes\s*\{[^}]*position:\s*absolute/);
    expect(css).toMatch(/\.photo-atlas__chart-decoration-space\s*\{[^}]*min-height:\s*4\.5rem/);
  });

  it('contains the agreed tablet, wide-landscape, compact and reduced-motion rules', () => {
    expect(css).toContain('@media (min-width: 44rem)');
    expect(css).toContain('@media (min-width: 64rem) and (orientation: landscape) and (min-height: 521px)');
    expect(css).toContain('@media (orientation: portrait), (max-height: 520px)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toMatch(/\.photo-atlas__more ul\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  });
});
