import { describe, expect, it } from 'vitest';
import { validateDeploySecurity } from './deploySecurity.js';

const validConfig = () => ({
  r2_buckets: [
    { binding: 'BUCKET', bucket_name: 'photos-prod' },
    { binding: 'OTHER_BUCKET', bucket_name: 'unrelated' },
    { binding: 'PRIVATE_BUCKET', bucket_name: 'messages-prod' },
  ],
  ratelimits: [
    { name: 'CONTACT_RATE_LIMITER', namespace_id: '1001', simple: { limit: 20, period: 60 } },
    { name: 'OTHER_LIMITER', namespace_id: '2001', simple: { limit: 3, period: 10 } },
  ],
  vars: {
    ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com',
    ACCESS_AUD: 'access-audience',
    R2_PUBLIC_URL: 'https://photos.example',
    TURNSTILE_SITEKEY: '0x4AAAA-example',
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
        ACCESS_AUD: 'staging-audience',
        R2_PUBLIC_URL: 'https://photos-stage.example',
        TURNSTILE_SITEKEY: '0x4AAAA-stage',
      },
    },
  },
});

describe('validateDeploySecurity', () => {
  it('accepts an empty sitekey unless TURNSTILE_REQUIRED is "true"', () => {
    const optional = validConfig();
    optional.vars.TURNSTILE_SITEKEY = '';
    expect(validateDeploySecurity(optional, 'production')).toEqual([]);
    optional.vars.TURNSTILE_REQUIRED = 'true';
    expect(validateDeploySecurity(optional, 'production').join('\n')).toMatch(/vars\.TURNSTILE_SITEKEY/);
  });

  it('accetta config valide per produzione e staging senza mutarle', () => {
    const config = validConfig();
    const snapshot = structuredClone(config);
    expect(validateDeploySecurity(config, 'production')).toEqual([]);
    expect(validateDeploySecurity(config, 'staging')).toEqual([]);
    expect(config).toEqual(snapshot);
  });

  it('trova binding per nome e conserva binding/limiter estranei', () => {
    const config = validConfig();
    config.r2_buckets.reverse();
    expect(validateDeploySecurity(config, 'production')).toEqual([]);
    expect(config.r2_buckets[0].binding).toBe('PRIVATE_BUCKET');
  });

  it('rifiuta binding mancanti o condivisi, protezioni placeholder e limiter invalidi', () => {
    const config = validConfig();
    config.r2_buckets[2].bucket_name = config.r2_buckets[0].bucket_name;
    config.vars.TURNSTILE_SITEKEY = 'placeholder';
    config.ratelimits[0].simple.period = 30;
    const errors = validateDeploySecurity(config, 'production').join('\n');
    expect(errors).toMatch(/PRIVATE_BUCKET/);
    expect(errors).toMatch(/TURNSTILE_SITEKEY/);
    expect(errors).toMatch(/CONTACT_RATE_LIMITER/);
  });

  it('non eredita per staging e verifica bucket/namespace separati', () => {
    const config = validConfig();
    delete config.env.staging.r2_buckets;
    delete config.env.staging.ratelimits;
    delete config.env.staging.vars;
    expect(validateDeploySecurity(config, 'staging').join('\n')).toMatch(/staging\./);

    const complete = validConfig();
    complete.env.staging.r2_buckets[1].bucket_name = complete.r2_buckets[2].bucket_name;
    complete.env.staging.ratelimits[0].namespace_id = complete.ratelimits[0].namespace_id;
    const errors = validateDeploySecurity(complete, 'staging').join('\n');
    expect(errors).toMatch(/isolation/i);
  });

  it('rifiuta bucket messaggi che coincidono con una foto nell altro ambiente', () => {
    const stageUsesProdPhoto = validConfig();
    stageUsesProdPhoto.env.staging.r2_buckets[1].bucket_name = 'photos-prod';
    expect(validateDeploySecurity(stageUsesProdPhoto, 'staging').join('\n')).toMatch(
      /PRIVATE_BUCKET.*(photo|BUCKET)/i,
    );

    const prodUsesStagePhoto = validConfig();
    prodUsesStagePhoto.r2_buckets[2].bucket_name = 'photos-stage';
    expect(validateDeploySecurity(prodUsesStagePhoto, 'production').join('\n')).toMatch(
      /PRIVATE_BUCKET.*(photo|BUCKET)/i,
    );
  });

  it('segnala strutture malformate e valori vuoti o non stringa senza lanciare', () => {
    const malformedBuckets = { ...validConfig(), r2_buckets: {} };
    expect(() => validateDeploySecurity(malformedBuckets)).not.toThrow();
    expect(validateDeploySecurity(malformedBuckets).join('\n')).toMatch(/r2_buckets/i);

    const malformedLimiters = { ...validConfig(), ratelimits: null };
    expect(() => validateDeploySecurity(malformedLimiters)).not.toThrow();
    expect(validateDeploySecurity(malformedLimiters).join('\n')).toMatch(/ratelimits/i);

    const malformedStage = validConfig();
    malformedStage.env.staging.r2_buckets = {};
    malformedStage.env.staging.ratelimits = 'not-an-array';
    expect(() => validateDeploySecurity(malformedStage, 'staging')).not.toThrow();
    const stageErrors = validateDeploySecurity(malformedStage, 'staging').join('\n');
    expect(stageErrors).toMatch(/env\.staging.*r2_buckets/i);
    expect(stageErrors).toMatch(/env\.staging.*ratelimits/i);

    const invalidValues = validConfig();
    invalidValues.r2_buckets[0].bucket_name = '   ';
    invalidValues.r2_buckets[2].bucket_name = 42;
    invalidValues.vars.ACCESS_AUD = 42;
    invalidValues.vars.TURNSTILE_SITEKEY = '';
    const valueErrors = validateDeploySecurity(invalidValues).join('\n');
    expect(valueErrors).toMatch(/r2_buckets\.BUCKET/);
    expect(valueErrors).toMatch(/r2_buckets\.PRIVATE_BUCKET/);
    expect(valueErrors).toMatch(/vars\.ACCESS_AUD/);
    expect(valueErrors).not.toContain('42');
  });

  it('rifiuta i nomi bucket segnaposto di wrangler.example.json', () => {
    const config = validConfig();
    config.r2_buckets[2].bucket_name = 'il-tuo-bucket-private';
    expect(validateDeploySecurity(config).join('\n')).toMatch(/PRIVATE_BUCKET.*placeholder/i);
  });
});
