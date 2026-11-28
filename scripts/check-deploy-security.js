#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { validateDeploySecurity } from '../src/utils/deploySecurity.js';

const configPath = process.argv[2] || 'wrangler.json';
const environment = process.argv[3] || 'production';

if (process.argv.length > 4) {
  console.error('Usage: npm run security:check -- [config-path] [production|staging]');
  process.exit(2);
}
if (!['production', 'staging'].includes(environment)) {
  console.error('environment: use production or staging.');
  process.exit(2);
}

let config;
try {
  config = JSON.parse(readFileSync(configPath, 'utf8'));
} catch {
  console.error(`config: cannot read or parse ${configPath}.`);
  process.exit(2);
}

const errors = validateDeploySecurity(config, environment);
if (errors.length) {
  console.error(`Security preflight failed (${environment}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Security preflight passed for ${environment}.`);
console.log('Still check that PRIVATE_BUCKET is private and, with Turnstile, that the remote TURNSTILE_SECRET is set.');
