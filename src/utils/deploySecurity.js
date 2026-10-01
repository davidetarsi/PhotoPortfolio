const PLACEHOLDER_RE = /placeholder|your-|il-tuo-|paste-|inserisci|incolla|pub-[xy]+\.r2\.dev/i;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isConfiguredString(value) {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim() &&
    !PLACEHOLDER_RE.test(value);
}

function add(errors, field, message) {
  errors.push(`${field}: ${message}`);
}

function validOrigin(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.origin === value &&
      parsed.pathname === '/' && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

function validateEnvironment(config, environment, errors) {
  const prefix = environment === 'staging' ? 'env.staging.' : '';
  const current = environment === 'staging' ? config?.env?.staging : config;
  if (!isRecord(current)) {
    add(errors, `${prefix || 'config.'}environment`, 'configurazione non valida.');
    return {};
  }
  const buckets = current.r2_buckets;
  if (!Array.isArray(buckets)) add(errors, `${prefix}r2_buckets`, 'deve essere una lista di binding.');
  const photo = Array.isArray(buckets) ? buckets.find(binding => binding?.binding === 'BUCKET') : undefined;
  const messages = Array.isArray(buckets) ? buckets.find(binding => binding?.binding === 'MESSAGES_BUCKET') : undefined;
  if (!isConfiguredString(photo?.bucket_name)) {
    add(errors, `${prefix}r2_buckets.BUCKET`, 'binding photo mancante o segnaposto.');
  }
  if (!isConfiguredString(messages?.bucket_name)) {
    add(errors, `${prefix}r2_buckets.MESSAGES_BUCKET`, 'binding privata dei messaggi mancante o segnaposto.');
  }
  if (isConfiguredString(photo?.bucket_name) && isConfiguredString(messages?.bucket_name) &&
      photo.bucket_name === messages.bucket_name) {
    add(errors, `${prefix}r2_buckets.MESSAGES_BUCKET`, 'deve usare un bucket distinto da BUCKET.');
  }

  const vars = current.vars;
  if (!isRecord(vars)) add(errors, `${prefix}vars`, 'deve essere un oggetto di configurazione.');
  for (const name of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'TURNSTILE_SITEKEY', 'R2_PUBLIC_URL']) {
    const value = vars?.[name];
    if (!isConfiguredString(value)) {
      add(errors, `${prefix}vars.${name}`, 'valore mancante o segnaposto.');
    }
  }
  if (isConfiguredString(vars?.ACCESS_TEAM_DOMAIN) &&
      !/^[a-z0-9-]+\.cloudflareaccess\.com$/i.test(vars.ACCESS_TEAM_DOMAIN)) {
    add(errors, `${prefix}vars.ACCESS_TEAM_DOMAIN`, 'formato non valido.');
  }
  if (isConfiguredString(vars?.R2_PUBLIC_URL) && !validOrigin(vars.R2_PUBLIC_URL)) {
    add(errors, `${prefix}vars.R2_PUBLIC_URL`, 'deve essere un origine HTTPS valida.');
  }

  const limiters = current.ratelimits;
  if (!Array.isArray(limiters)) add(errors, `${prefix}ratelimits`, 'deve essere una lista di binding.');
  const rate = Array.isArray(limiters)
    ? limiters.find(binding => binding?.name === 'CONTACT_RATE_LIMITER') : undefined;
  if (!rate || typeof rate.namespace_id !== 'string' || !/^[1-9]\d*$/.test(rate.namespace_id) ||
      !Number.isInteger(rate.simple?.limit) || rate.simple.limit < 1 ||
      ![10, 60].includes(rate.simple?.period)) {
    add(errors, `${prefix}ratelimits.CONTACT_RATE_LIMITER`,
      'dichiarazione non valida: namespace numerico positivo, limit positivo e period 10 o 60.');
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
    return ['environment: usare production oppure staging.'];
  }
  const errors = [];
  if (!isRecord(config)) return ['config: deve contenere un oggetto.'];
  const prod = validateEnvironment(config, 'production', errors);
  const stageConfig = isRecord(config.env) ? config.env.staging : undefined;
  const stagePhotoName = findBucketName(stageConfig, 'BUCKET');
  const prodPhotoName = findBucketName(config, 'BUCKET');
  if (prod.messageName && stagePhotoName && prod.messageName === stagePhotoName) {
    add(errors, 'r2_buckets.MESSAGES_BUCKET', 'non può coincidere con il bucket foto di staging.');
  }
  if (environment === 'staging') {
    if (!isRecord(config.env) || !isRecord(config.env.staging)) {
      add(errors, 'env.staging', 'configurazione completa mancante.');
      return errors;
    }
    const stage = validateEnvironment(config, 'staging', errors);
    if (stage.messageName && prodPhotoName && stage.messageName === prodPhotoName) {
      add(errors, 'env.staging.r2_buckets.MESSAGES_BUCKET', 'non può coincidere con il bucket foto di production.');
    }
    if (stage.messageName && prod.messageName && stage.messageName === prod.messageName) {
      add(errors, 'env.staging.r2_buckets.MESSAGES_BUCKET', 'isolamento staging/prod assente.');
    }
    if (stage.namespace && prod.namespace && stage.namespace === prod.namespace) {
      add(errors, 'env.staging.ratelimits.CONTACT_RATE_LIMITER', 'namespace condiviso con production: isolamento staging assente.');
    }
  }
  return errors;
}
