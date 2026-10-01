import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const tempDirs = [];
const script = resolve('scripts/check-deploy-security.js');
const createConfig = () => ({
  r2_buckets: [
    { binding: 'BUCKET', bucket_name: 'photos-prod' },
    { binding: 'MESSAGES_BUCKET', bucket_name: 'messages-prod' },
  ],
  ratelimits: [{ name: 'CONTACT_RATE_LIMITER', namespace_id: '1001', simple: { limit: 20, period: 60 } }],
  vars: {
    ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'prod-aud',
    R2_PUBLIC_URL: 'https://photos.example', TURNSTILE_SITEKEY: '0x4AAAA-prod',
  },
  env: { staging: {
    r2_buckets: [
      { binding: 'BUCKET', bucket_name: 'photos-stage' },
      { binding: 'MESSAGES_BUCKET', bucket_name: 'messages-stage' },
    ],
    ratelimits: [{ name: 'CONTACT_RATE_LIMITER', namespace_id: '1002', simple: { limit: 20, period: 60 } }],
    vars: {
      ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'stage-aud',
      R2_PUBLIC_URL: 'https://stage.example', TURNSTILE_SITEKEY: '0x4AAAA-stage',
    },
  } },
});
const writeConfig = config => {
  const dir = mkdtempSync(join(tmpdir(), 'security-preflight-'));
  tempDirs.push(dir);
  const path = join(dir, 'wrangler.json');
  writeFileSync(path, JSON.stringify(config));
  return path;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('security:check CLI', () => {
  it('valida configurazioni sintetiche senza modificarle', () => {
    const config = createConfig();
    const path = writeConfig(config);
    const before = readFileSync(path, 'utf8');
    for (const environment of ['production', 'staging']) {
      const result = spawnSync(process.execPath, [script, path, environment], { encoding: 'utf8' });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`superato per ${environment}`);
    }
    expect(readFileSync(path, 'utf8')).toBe(before);
  });

  it('rifiuta un ambiente CLI non valido senza mostrare valori configurati', () => {
    const path = writeConfig(createConfig());
    const result = spawnSync(process.execPath, [script, path, 'preview'], { encoding: 'utf8' });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('environment');
    expect(result.stderr).not.toContain('prod-aud');
  });

  it('segnala il file assente in modo deterministico', () => {
    const result = spawnSync(process.execPath, [script, '/nonexistent/wrangler.json', 'production'], { encoding: 'utf8' });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('config: impossibile leggere');
    expect(result.stderr).not.toContain('TURNSTILE_SECRET');
  });
});
