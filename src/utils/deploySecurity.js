const PLACEHOLDER_RE = /placeholder|your-|paste-|inserisci|incolla|pub-[xy]+\.r2\.dev/i;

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
  const photo = current?.r2_buckets?.find(binding => binding?.binding === 'BUCKET');
  const messages = current?.r2_buckets?.find(binding => binding?.binding === 'MESSAGES_BUCKET');
  if (!photo?.bucket_name || PLACEHOLDER_RE.test(photo.bucket_name)) {
    add(errors, `${prefix}r2_buckets.BUCKET`, 'binding photo mancante o segnaposto.');
  }
  if (!messages?.bucket_name || PLACEHOLDER_RE.test(messages.bucket_name)) {
    add(errors, `${prefix}r2_buckets.MESSAGES_BUCKET`, 'binding privata dei messaggi mancante o segnaposto.');
  }
  if (photo?.bucket_name && messages?.bucket_name && photo.bucket_name === messages.bucket_name) {
    add(errors, `${prefix}r2_buckets.MESSAGES_BUCKET`, 'deve usare un bucket distinto da BUCKET.');
  }

  const vars = current?.vars;
  for (const name of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'TURNSTILE_SITEKEY', 'R2_PUBLIC_URL']) {
    const value = vars?.[name];
    if (typeof value !== 'string' || value.trim() === '' || PLACEHOLDER_RE.test(value)) {
      add(errors, `${prefix}vars.${name}`, 'valore mancante o segnaposto.');
    }
  }
  if (vars?.ACCESS_TEAM_DOMAIN && !/^[a-z0-9-]+\.cloudflareaccess\.com$/i.test(vars.ACCESS_TEAM_DOMAIN)) {
    add(errors, `${prefix}vars.ACCESS_TEAM_DOMAIN`, 'formato non valido.');
  }
  if (vars?.R2_PUBLIC_URL && !validOrigin(vars.R2_PUBLIC_URL)) {
    add(errors, `${prefix}vars.R2_PUBLIC_URL`, 'deve essere un origine HTTPS valida.');
  }
  if (vars?.R2_PUBLIC_URL && PLACEHOLDER_RE.test(vars.R2_PUBLIC_URL)) {
    add(errors, `${prefix}vars.R2_PUBLIC_URL`, 'valore segnaposto.');
  }

  const rate = current?.ratelimits?.find(binding => binding?.name === 'CONTACT_RATE_LIMITER');
  if (!rate || typeof rate.namespace_id !== 'string' || !/^[1-9]\d*$/.test(rate.namespace_id) ||
      !Number.isInteger(rate.simple?.limit) || rate.simple.limit < 1 ||
      ![10, 60].includes(rate.simple?.period)) {
    add(errors, `${prefix}ratelimits.CONTACT_RATE_LIMITER`,
      'dichiarazione non valida: namespace numerico positivo, limit positivo e period 10 o 60.');
  }
  return { photoName: photo?.bucket_name, messageName: messages?.bucket_name, namespace: rate?.namespace_id };
}

export function validateDeploySecurity(config, environment = 'production') {
  if (!['production', 'staging'].includes(environment)) {
    return ['environment: usare production oppure staging.'];
  }
  const errors = [];
  const prod = validateEnvironment(config, 'production', errors);
  if (environment === 'staging') {
    if (!config?.env?.staging || typeof config.env.staging !== 'object') {
      add(errors, 'env.staging', 'configurazione completa mancante.');
      return errors;
    }
    const stage = validateEnvironment(config, 'staging', errors);
    if (stage.messageName && prod.messageName && stage.messageName === prod.messageName) {
      add(errors, 'env.staging.r2_buckets.MESSAGES_BUCKET', 'isolamento staging/prod assente.');
    }
    if (stage.namespace && prod.namespace && stage.namespace === prod.namespace) {
      add(errors, 'env.staging.ratelimits.CONTACT_RATE_LIMITER', 'namespace condiviso con production: isolamento staging assente.');
    }
  }
  return errors;
}
