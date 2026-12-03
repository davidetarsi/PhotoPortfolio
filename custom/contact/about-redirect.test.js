// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// /about is a built file (about.html): Cloudflare serves it before the Worker runs, so the
// move to /contatti lives in public/_redirects, which applies before the static files.
it('sends /about to the contact page with a temporary redirect', () => {
  const rules = readFileSync(new URL('../../public/_redirects', import.meta.url), 'utf8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
  expect(rules).toContain('/about /contatti 302');
});
