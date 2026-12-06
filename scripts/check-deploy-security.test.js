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
    { binding: 'PRIVATE_BUCKET', bucket_name: 'messages-prod' },
  ],
  ratelimits: [{ name: 'CONTACT_RATE_LIMITER', namespace_id: '1001', simple: { limit: 20, period: 60 } }],
  vars: {
    ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com',
    ACCESS_AUD: 'prod-aud',
    R2_PUBLIC_URL: 'https://photos.example',
    TURNSTILE_SITEKEY: '0x4AAAA-prod',
  },
  env: {
    staging: {
      r2_buckets: [
        { binding: 'BUCKET', bucket_name: 'photos-stage' },
        { binding: 'PRIVATE_BUCKET', bucket_name: 'messages-stage' },
      ],
      ratelimits: [{ name: 'CONTACT_RATE_LIMITER', namespace_id: '1002', simple: { limit: 20, period: 60 } }],
      vars: {
        ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com',
        ACCESS_AUD: 'stage-aud',
        R2_PUBLIC_URL: 'https://stage.example',
        TURNSTILE_SITEKEY: '0x4AAAA-stage',
      },
    },
  },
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
      expect(result.stdout).toContain(`passed for ${environment}`);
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
    const result = spawnSync(process.execPath, [script, '/nonexistent/wrangler.json', 'production'], {
      encoding: 'utf8',
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('config: cannot read');
    expect(result.stderr).not.toContain('TURNSTILE_SECRET');
  });

  it('segnala strutture malformate e valori vuoti senza mostrare contenuti', () => {
    for (const { config, environment } of [
      { config: { ...createConfig(), r2_buckets: {} }, environment: 'production' },
      { config: { ...createConfig(), ratelimits: null }, environment: 'production' },
      {
        config: { ...createConfig(), env: { staging: { ...createConfig().env.staging, ratelimits: {} } } },
        environment: 'staging',
      },
      {
        config: {
          ...createConfig(),
          vars: { ...createConfig().vars, ACCESS_AUD: { secret: 'PRIVATE_SENTINEL' } },
        },
        environment: 'production',
      },
    ]) {
      if (config.vars) config.vars.TURNSTILE_SITEKEY = '   ';
      const result = spawnSync(process.execPath, [script, writeConfig(config), environment], {
        encoding: 'utf8',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/r2_buckets|ratelimits|vars\.ACCESS_AUD|vars\.TURNSTILE_SITEKEY/);
      expect(result.stderr).not.toContain('PRIVATE_SENTINEL');
      expect(result.stderr).not.toContain('TypeError');
      expect(result.stderr).not.toContain('at validate');
    }
  });

  it('rifiuta il placeholder bucket dell esempio senza stampare i valori', () => {
    const config = createConfig();
    config.r2_buckets[1].bucket_name = 'il-tuo-bucket-messages';
    const result = spawnSync(process.execPath, [script, writeConfig(config), 'production'], {
      encoding: 'utf8',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('r2_buckets.PRIVATE_BUCKET');
    expect(result.stderr).not.toContain('il-tuo-bucket-messages');
  });
});
