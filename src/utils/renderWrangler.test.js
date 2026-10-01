import { describe, it, expect } from 'vitest';
import { renderWrangler } from './renderWrangler.js';

const EXAMPLE = {
  name: 'il-tuo-portfolio',
  main: 'src/worker.js',
  r2_buckets: [
    { binding: 'BUCKET', bucket_name: 'il-tuo-bucket' },
    { binding: 'CUSTOM_BUCKET', bucket_name: 'custom' },
    { binding: 'MESSAGES_BUCKET', bucket_name: 'il-tuo-bucket-messages' },
  ],
  ratelimits: [
    { name: 'CONTACT_RATE_LIMITER', namespace_id: '1001', simple: { limit: 20, period: 60 } },
    { name: 'CUSTOM_LIMITER', namespace_id: '2001', simple: { limit: 3, period: 10 } },
  ],
  vars: { ACCESS_TEAM_DOMAIN: 'x', ACCESS_AUD: 'y', R2_PUBLIC_URL: 'z' },
  env: { staging: {
    r2_buckets: [
      { binding: 'BUCKET', bucket_name: 'il-tuo-bucket-staging' },
      { binding: 'MESSAGES_BUCKET', bucket_name: 'il-tuo-bucket-messages-staging' },
    ],
    ratelimits: [{ name: 'CONTACT_RATE_LIMITER', namespace_id: '1002', simple: { limit: 20, period: 60 } }],
    vars: { KEEP: 'yes' },
  } },
};

const OUTPUTS_WITH_STAGING = {
  project_name: 'mario-portfolio',
  bucket_prod: 'mario-portfolio',
  bucket_messages_prod: 'mario-portfolio-messages',
  bucket_staging: 'mario-portfolio-staging',
  bucket_messages_staging: 'mario-portfolio-messages-staging',
  r2_public_url_prod: 'https://img.mario.com',
  r2_public_url_staging: 'https://pub-bbb.r2.dev',
  access_aud_prod: 'aud-prod',
  access_aud_staging: 'aud-staging',
  access_team_domain: 'mario.cloudflareaccess.com',
};

const OUTPUTS_PROD_ONLY = {
  project_name: 'mario-portfolio',
  bucket_prod: 'mario-portfolio',
  bucket_messages_prod: 'mario-portfolio-messages',
  r2_public_url_prod: 'https://img.mario.com',
  access_aud_prod: 'aud-prod',
  access_team_domain: 'mario.cloudflareaccess.com',
};

describe('renderWrangler', () => {
  it('sostituisce nomi, bucket e vars di produzione', () => {
    const r = renderWrangler(EXAMPLE, OUTPUTS_WITH_STAGING);
    expect(r.name).toBe('mario-portfolio');
    expect(r.r2_buckets[0].bucket_name).toBe('mario-portfolio');
    expect(r.r2_buckets.find(binding => binding.binding === 'MESSAGES_BUCKET').bucket_name)
      .toBe('mario-portfolio-messages');
    expect(r.vars.R2_PUBLIC_URL).toBe('https://img.mario.com');
    expect(r.vars.ACCESS_AUD).toBe('aud-prod');
    expect(r.vars.ACCESS_TEAM_DOMAIN).toBe('mario.cloudflareaccess.com');
  });

  it('sostituisce anche il blocco staging, con i suoi valori', () => {
    const r = renderWrangler(EXAMPLE, OUTPUTS_WITH_STAGING);
    expect(r.env.staging.name).toBe('mario-portfolio-staging');
    expect(r.env.staging.r2_buckets[0].bucket_name).toBe('mario-portfolio-staging');
    expect(r.env.staging.r2_buckets.find(binding => binding.binding === 'MESSAGES_BUCKET').bucket_name)
      .toBe('mario-portfolio-messages-staging');
    expect(r.env.staging.vars.R2_PUBLIC_URL).toBe('https://pub-bbb.r2.dev');
    expect(r.env.staging.vars.ACCESS_AUD).toBe('aud-staging');
  });

  it('non muta l oggetto di esempio ricevuto', () => {
    const copia = structuredClone(EXAMPLE);
    renderWrangler(EXAMPLE, OUTPUTS_WITH_STAGING);
    expect(EXAMPLE).toEqual(copia);
  });

  it('conserva i campi che non dipendono dall infrastruttura', () => {
    const r = renderWrangler(EXAMPLE, OUTPUTS_WITH_STAGING);
    expect(r.main).toBe('src/worker.js');
  });

  it('fallisce con messaggio parlante se manca una chiave', () => {
    const { access_aud_prod, ...incompleti } = OUTPUTS_WITH_STAGING;
    expect(() => renderWrangler(EXAMPLE, incompleti)).toThrow(/access_aud_prod/);
  });

  it('removes env entirely when all staging outputs are absent', () => {
    const r = renderWrangler(EXAMPLE, OUTPUTS_PROD_ONLY);
    expect(r).not.toHaveProperty('env');
  });

  it('builds a complete staging block when all three staging outputs exist', () => {
    const r = renderWrangler(EXAMPLE, OUTPUTS_WITH_STAGING);
    expect(r.env.staging).toEqual({
      name: 'mario-portfolio-staging',
      r2_buckets: [
        { binding: 'BUCKET', bucket_name: 'mario-portfolio-staging' },
        { binding: 'MESSAGES_BUCKET', bucket_name: 'mario-portfolio-messages-staging' },
      ],
      vars: {
        KEEP: 'yes',
        ACCESS_TEAM_DOMAIN: 'mario.cloudflareaccess.com',
        ACCESS_AUD: 'aud-staging',
        R2_PUBLIC_URL: 'https://pub-bbb.r2.dev',
        TURNSTILE_SITEKEY: '',
      },
      ratelimits: [{ name: 'CONTACT_RATE_LIMITER', namespace_id: '1002', simple: { limit: 20, period: 60 } }],
    });
  });

  it('rejects a partial staging output group', () => {
    expect(() => renderWrangler(EXAMPLE, {
      ...OUTPUTS_PROD_ONLY,
      bucket_staging: 'mario-portfolio-staging',
    })).toThrow(/bucket_staging, bucket_messages_staging, r2_public_url_staging, access_aud_staging/);
  });

  it('requires a private production message bucket output', () => {
    const { bucket_messages_prod, ...missing } = OUTPUTS_PROD_ONLY;
    expect(() => renderWrangler(EXAMPLE, missing)).toThrow(/bucket_messages_prod/);
  });

  it('preserves custom buckets and rate limit declarations in both environments', () => {
    const rendered = renderWrangler(EXAMPLE, OUTPUTS_WITH_STAGING);
    expect(rendered.r2_buckets.find(binding => binding.binding === 'CUSTOM_BUCKET')).toBeDefined();
    expect(rendered.ratelimits.find(binding => binding.name === 'CUSTOM_LIMITER')).toBeDefined();
    expect(rendered.env.staging.ratelimits).toEqual(EXAMPLE.env.staging.ratelimits);
    expect(rendered.env.staging.vars.KEEP).toBe('yes');
  });

  it('turnstile spento: sitekey vuota, non un errore', () => {
    const { turnstile_sitekey: _, ...senzaStaging } = OUTPUTS_PROD_ONLY;
    const rProd = renderWrangler(EXAMPLE, senzaStaging);
    expect(rProd.vars.TURNSTILE_SITEKEY).toBe('');

    const { turnstile_sitekey: __, ...senza } = OUTPUTS_WITH_STAGING;
    const rStaging = renderWrangler(EXAMPLE, senza);
    expect(rStaging.vars.TURNSTILE_SITEKEY).toBe('');
    expect(rStaging.env.staging.vars.TURNSTILE_SITEKEY).toBe('');
  });
});
