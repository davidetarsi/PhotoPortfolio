import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('custom/pages/fotografia.html', 'utf8');

describe('photography page shell', () => {
  it('mounts photography without the global navigation shell or reserved nav height', () => {
    expect(page).not.toMatch(/<header\b/);
    expect(page).toMatch(/<main\b[^>]*id="photography-root"/);
    expect(page).not.toMatch(/<main\b[^>]*class="page-main"[^>]*id="photography-root"/);
    expect(page).toMatch(/<div\b[^>]*id="site-footer"/);
    expect(page.indexOf('id="photography-root"')).toBeLessThan(page.indexOf('id="site-footer"'));
  });
});
