const PLACEHOLDER_RE = /placeholder|your-|il-tuo-|paste-|inserisci|incolla|pub-[xy]+\.r2\.dev/i;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isConfiguredString(value) {
  return (
    typeof value === 'string' && value.trim() !== '' && value === value.trim() && !PLACEHOLDER_RE.test(value)
  );
}

function add(errors, field, message) {
  errors.push(`${field}: ${message}`);
}

function validOrigin(value) {
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      parsed.origin === value &&
      parsed.pathname === '/' &&
      !parsed.search &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

function validateEnvironment(config, environment, errors) {
  const prefix = environment === 'staging' ? 'env.staging.' : '';
  const current = environment === 'staging' ? config?.env?.staging : config;
  if (!isRecord(current)) {
    add(errors, `${prefix || 'config.'}environment`, 'invalid configuration.');
    return {};
  }
  const buckets = current.r2_buckets;
  if (!Array.isArray(buckets)) add(errors, `${prefix}r2_buckets`, 'must be a list of bindings.');
  const photo = Array.isArray(buckets) ? buckets.find(binding => binding?.binding === 'BUCKET') : undefined;
  const messages = Array.isArray(buckets)
    ? buckets.find(binding => binding?.binding === 'PRIVATE_BUCKET')
    : undefined;
  if (!isConfiguredString(photo?.bucket_name)) {
    add(errors, `${prefix}r2_buckets.BUCKET`, 'photo binding missing or a placeholder.');
  }
  if (!isConfiguredString(messages?.bucket_name)) {
    add(errors, `${prefix}r2_buckets.PRIVATE_BUCKET`, 'private binding missing or a placeholder.');
  }
  if (
    isConfiguredString(photo?.bucket_name) &&
    isConfiguredString(messages?.bucket_name) &&
    photo.bucket_name === messages.bucket_name
  ) {
    add(errors, `${prefix}r2_buckets.PRIVATE_BUCKET`, 'must use a bucket other than BUCKET.');
  }

  const vars = current.vars;
  if (!isRecord(vars)) add(errors, `${prefix}vars`, 'must be a configuration object.');
  // The Turnstile sitekey is required only where the form is told to require Turnstile
  // (TURNSTILE_REQUIRED "true"); a value that is set must never be a placeholder.
  const required = ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'R2_PUBLIC_URL'];
  if (
    vars?.TURNSTILE_REQUIRED === 'true' ||
    (typeof vars?.TURNSTILE_SITEKEY === 'string' && vars.TURNSTILE_SITEKEY !== '')
  ) {
    required.push('TURNSTILE_SITEKEY');
  }
  for (const name of required) {
    const value = vars?.[name];
    if (!isConfiguredString(value)) {
      add(errors, `${prefix}vars.${name}`, 'missing value or a placeholder.');
    }
  }
  if (
    isConfiguredString(vars?.ACCESS_TEAM_DOMAIN) &&
    !/^[a-z0-9-]+\.cloudflareaccess\.com$/i.test(vars.ACCESS_TEAM_DOMAIN)
  ) {
    add(errors, `${prefix}vars.ACCESS_TEAM_DOMAIN`, 'invalid format.');
  }
  if (isConfiguredString(vars?.R2_PUBLIC_URL) && !validOrigin(vars.R2_PUBLIC_URL)) {
    add(errors, `${prefix}vars.R2_PUBLIC_URL`, 'must be a valid HTTPS origin.');
  }

  const limiters = current.ratelimits;
  if (!Array.isArray(limiters)) add(errors, `${prefix}ratelimits`, 'must be a list of bindings.');
  const rate = Array.isArray(limiters)
    ? limiters.find(binding => binding?.name === 'CONTACT_RATE_LIMITER')
    : undefined;
  if (
    !rate ||
    typeof rate.namespace_id !== 'string' ||
    !/^[1-9]\d*$/.test(rate.namespace_id) ||
    !Number.isInteger(rate.simple?.limit) ||
    rate.simple.limit < 1 ||
    ![10, 60].includes(rate.simple?.period)
  ) {
    add(
      errors,
      `${prefix}ratelimits.CONTACT_RATE_LIMITER`,
      'invalid declaration: positive numeric namespace, positive limit and period 10 or 60.',
    );
  }
  return {
    photoName: isConfiguredString(photo?.bucket_name) ? photo.bucket_name : undefined,
    messageName: isConfiguredString(messages?.bucket_name) ? messages.bucket_name : undefined,
    namespace: rate?.namespace_id,
  };
}

function findBucketName(environment, bindingName) {
  if (!isRecord(environment) || !Array.isArray(environment.r2_buckets)) return undefined;
  const binding = environment.r2_buckets.find(candidate => candidate?.binding === bindingName);
  return isConfiguredString(binding?.bucket_name) ? binding.bucket_name : undefined;
}

export function validateDeploySecurity(config, environment = 'production') {
  if (!['production', 'staging'].includes(environment)) {
    return ['environment: use production or staging.'];
  }
  const errors = [];
  if (!isRecord(config)) return ['config: must contain an object.'];
  const prod = validateEnvironment(config, 'production', errors);
  const stageConfig = isRecord(config.env) ? config.env.staging : undefined;
  const stagePhotoName = findBucketName(stageConfig, 'BUCKET');
  const prodPhotoName = findBucketName(config, 'BUCKET');
  if (prod.messageName && stagePhotoName && prod.messageName === stagePhotoName) {
    add(errors, 'r2_buckets.PRIVATE_BUCKET', 'must not be the staging photo bucket.');
  }
  if (environment === 'staging') {
    if (!isRecord(config.env) || !isRecord(config.env.staging)) {
      add(errors, 'env.staging', 'complete configuration missing.');
      return errors;
    }
    const stage = validateEnvironment(config, 'staging', errors);
    if (stage.messageName && prodPhotoName && stage.messageName === prodPhotoName) {
      add(errors, 'env.staging.r2_buckets.PRIVATE_BUCKET', 'must not be the production photo bucket.');
    }
    if (stage.messageName && prod.messageName && stage.messageName === prod.messageName) {
      add(errors, 'env.staging.r2_buckets.PRIVATE_BUCKET', 'no isolation between staging and production.');
    }
    if (stage.namespace && prod.namespace && stage.namespace === prod.namespace) {
      add(
        errors,
        'env.staging.ratelimits.CONTACT_RATE_LIMITER',
        'namespace shared with production: no staging isolation.',
      );
    }
  }
  return errors;
}
