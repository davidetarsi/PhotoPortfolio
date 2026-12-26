import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const tokens = read('./tokens.css');
const themes = read('./themes.css');
const controls = read('./controls.css');
const entry = read('../theme.css');

function declarations(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rule = themes.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  if (!rule) throw new Error(`Missing theme rule: ${selector}`);
  return Object.fromEntries(
    [...rule[1].matchAll(/(--personal-[\w-]+)\s*:\s*(#[\da-f]{3,8})\s*;/gi)].map(([, name, value]) => [
      name,
      value,
    ]),
  );
}

function luminance(hex) {
  const digits = hex.slice(1);
  const rgb =
    digits.length === 3
      ? [...digits].map(c => parseInt(c + c, 16))
      : digits.match(/../g).map(c => parseInt(c, 16));
  const linear = rgb.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('personal design system source contract', () => {
  it('pins the custom theme import order', () => {
    expect(entry.match(/@import[^;]+;/g)).toEqual([
      "@import './design-system/tokens.css';",
      "@import './design-system/themes.css';",
      "@import './design-system/controls.css';",
      "@import './design-system/page-ground.css';",
    ]);
  });

  it('declares scoped scales without changing upstream variables or global elements', () => {
    for (const token of [
      '--personal-space-1: 4px',
      '--personal-space-2: 8px',
      '--personal-space-3: 12px',
      '--personal-space-4: 16px',
      '--personal-space-6: 24px',
      '--personal-space-8: 32px',
      '--personal-space-12: 48px',
      '--personal-target: 44px',
      '--personal-focus-width: 3px',
      '--personal-focus-offset: 3px',
      '--personal-motion: 180ms',
    ]) {
      expect(tokens).toContain(token);
    }
    for (const token of [
      '--personal-radius-1: 4px',
      '--personal-radius-2: 8px',
      '--personal-radius-3: 16px',
      '--personal-font-size-body: 16px',
      '--personal-line-height-body: 1.5',
      '--personal-font-size-caption: 12px',
    ]) {
      expect(tokens).toContain(token);
    }
    for (const source of [tokens, themes, controls]) {
      // Upstream variables may be read (font families have one source) but never redefined.
      expect(source).not.toMatch(/:root|(^|[\s,])body\b|--(?:color|font|space)-[\w-]+\s*:/m);
      expect(source).not.toMatch(/(^|\s)(?:button|a)\s*\{/m);
    }
    expect(tokens).toContain(':where(.personal-theme, .personal-nav)');
  });

  it.each([
    [":where([data-personal-theme='software'], .personal-nav)", 4.5],
    [":where([data-personal-theme='photography'])", 4.5],
  ])('gives %s semantic foregrounds readable contrast', (selector, minimum) => {
    const theme = declarations(selector);
    expect(contrast(theme['--personal-text'], theme['--personal-bg'])).toBeGreaterThanOrEqual(minimum);
    expect(contrast(theme['--personal-text'], theme['--personal-surface'])).toBeGreaterThanOrEqual(minimum);
    expect(contrast(theme['--personal-muted'], theme['--personal-bg'])).toBeGreaterThanOrEqual(minimum);
    expect(contrast(theme['--personal-muted'], theme['--personal-surface'])).toBeGreaterThanOrEqual(minimum);
    expect(contrast(theme['--personal-accent'], theme['--personal-bg'])).toBeGreaterThanOrEqual(minimum);
    expect(contrast(theme['--personal-accent'], theme['--personal-surface'])).toBeGreaterThanOrEqual(minimum);
    expect(contrast(theme['--personal-on-accent'], theme['--personal-accent'])).toBeGreaterThanOrEqual(
      minimum,
    );
    expect(contrast(theme['--personal-focus'], theme['--personal-bg'])).toBeGreaterThanOrEqual(3);
    expect(contrast(theme['--personal-focus'], theme['--personal-surface'])).toBeGreaterThanOrEqual(3);
  });

  it('keeps the footer of the photography page readable on the sea it lies on', () => {
    const theme = declarations(":where([data-personal-theme='photography'])");
    const footer = read('../navigation/footer/site-footer.css');
    expect(footer).toContain('--color-muted: var(--personal-muted)');
    // The ground of the page shows through: the paper colour of the theme would cut the sea.
    expect(footer).not.toMatch(/background[\w-]*\s*:/);
    for (const colour of ['--personal-muted', '--personal-text'])
      expect(contrast(theme[colour], theme['--personal-chart-sea-3'])).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the eight category marks readable (3:1) on the sea, the land and the catalogue', () => {
    const theme = declarations(":where([data-personal-theme='photography'])");
    const grounds = [
      '--personal-bg',
      '--personal-surface',
      '--personal-chart-sea-1',
      '--personal-chart-sea-2',
      '--personal-chart-sea-3',
      '--personal-chart-land',
    ];
    for (let n = 1; n <= 8; n++) {
      for (const ground of grounds) {
        expect(
          contrast(theme[`--personal-marker-${n}`], theme[ground]),
          `marker ${n} on ${ground}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('keeps shared control rules inside personal scope and includes focus, selection, disabled, and reduced motion states', () => {
    expect(controls).toMatch(/\.personal-(?:action|selection)/);
    expect(controls).toMatch(/:focus-visible/);
    expect(controls).toMatch(/aria-pressed='true'/);
    expect(controls).toMatch(/:disabled/);
    expect(controls).toMatch(/prefers-reduced-motion/);
  });
});

describe('page ground before the page script runs', () => {
  // Linked in the head of every page through theme.css: these rules paint before React mounts.
  const pageGround = read('./page-ground.css');
  const ground = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return pageGround.match(
      new RegExp(`${escaped}\\s*\\{[^}]*background-color:\\s*(#[\\da-f]{3,8})`, 'i'),
    )?.[1];
  };

  it('paints the contact page with the photography ground', () => {
    const photography = declarations(":where([data-personal-theme='photography'])");
    expect(ground('html:has(#contact-root),\nhtml:has(#contact-root) body')).toBe(
      photography['--personal-bg'],
    );
  });

  it('paints the chart page with the sea of the chart, so the chart rises from its own sea (Davide, 14/12/2026)', () => {
    const photography = declarations(":where([data-personal-theme='photography'])");
    const rule = pageGround.match(/html:has\(#photography-root\)\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(
      new RegExp(
        `linear-gradient\\(\\s*145deg,\\s*${photography['--personal-chart-sea-1']} 0%,\\s*${photography['--personal-chart-sea-2']} 53%,\\s*${photography['--personal-chart-sea-3']} 100%\\s*\\)`,
      ),
    );
    expect(rule).toMatch(new RegExp(`background-color:\\s*${photography['--personal-chart-sea-3']}`));
    // The body lets the html's sea show through instead of painting its own ground.
    expect(pageGround).toMatch(/html:has\(#photography-root\) body\s*\{[^}]*background:\s*transparent/);
  });

  it('paints the software pages with the software ground', () => {
    const software = declarations(":where([data-personal-theme='software'], .personal-nav)");
    expect(ground('html:has(#software-root),\nhtml:has(#software-root) body')).toBe(
      software['--personal-bg'],
    );
  });
});
