import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('custom/pages/fotografia.html', 'utf8');

describe('photography page shell', () => {
  it('reserves the fixed navigation height before the page content', () => {
    expect(page).toMatch(/<main\b[^>]*class="page-main"[^>]*id="photography-root"/);
  });
});
