#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { validateDeploySecurity } from '../src/utils/deploySecurity.js';

const configPath = process.argv[2] || 'wrangler.json';
const environment = process.argv[3] || 'production';

if (process.argv.length > 4) {
  console.error('Uso: npm run security:check -- [config-path] [production|staging]');
  process.exit(2);
}
if (!['production', 'staging'].includes(environment)) {
  console.error('environment: usare production oppure staging.');
  process.exit(2);
}

let config;
try {
  config = JSON.parse(readFileSync(configPath, 'utf8'));
} catch {
  console.error(`config: impossibile leggere o analizzare ${configPath}.`);
  process.exit(2);
}

const errors = validateDeploySecurity(config, environment);
if (errors.length) {
  console.error(`Security preflight non superato (${environment}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Security preflight superato per ${environment}.`);
console.log('Controlla comunque che MESSAGES_BUCKET sia privato e che il secret remoto TURNSTILE_SECRET sia configurato.');
