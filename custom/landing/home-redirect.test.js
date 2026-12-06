// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Until the Software part is ready, the home opens the photography chart (decided 30/11/2026).
// Cloudflare serves public/_redirects with the static files, before the Worker runs.
it('sends the home to the photography chart with a temporary redirect', () => {
  const rules = readFileSync(new URL('../../public/_redirects', import.meta.url), 'utf8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
  expect(rules).toContain('/ /fotografia 302');
});
