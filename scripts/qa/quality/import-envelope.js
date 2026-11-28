const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safePath = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  !value.startsWith('/') &&
  !/^[a-z][a-z\d+.-]*:/i.test(value) &&
  !value.split(/[\\/]/).includes('..');
const statuses = new Set(['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED', 'NOT_RUN', 'NOT_APPLICABLE']);

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (object(value))
    return `{${Object.keys(value)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

export function importQualityEnvelope({ envelope, expectedSha, expectedEnvironment }) {
  if (
    !object(envelope) ||
    envelope.schemaVersion !== 1 ||
    !Array.isArray(envelope.observations) ||
    typeof envelope.sha !== 'string' ||
    !/^[a-f0-9]{40,64}$/i.test(envelope.sha) ||
    !object(envelope.environment)
  )
    throw new TypeError('Malformed quality envelope');
  if (envelope.sha !== expectedSha) throw new TypeError('Quality envelope SHA mismatch');
  if (!object(expectedEnvironment) || stable(envelope.environment) !== stable(expectedEnvironment)) {
    throw new TypeError('Quality envelope environment mismatch');
  }
  // Exact matching permits explicit import, but unknown fields are preserved as
  // unknown; callers cannot infer comparability from this extraction function.
  const cells = new Set();
  for (const observation of envelope.observations) {
    if (
      !object(observation) ||
      typeof observation.checkId !== 'string' ||
      !observation.checkId.trim() ||
      typeof observation.engine !== 'string' ||
      !observation.engine.trim() ||
      !statuses.has(observation.status) ||
      !Array.isArray(observation.evidencePaths) ||
      !observation.evidencePaths.every(safePath) ||
      (observation.metrics !== null && !object(observation.metrics)) ||
      (observation.status === 'PASS'
        ? observation.reason !== null
        : typeof observation.reason !== 'string' || !observation.reason.trim())
    ) {
      throw new TypeError('Malformed quality observation');
    }
    const key = `${observation.checkId}\0${observation.engine}`;
    if (cells.has(key))
      throw new TypeError(`Duplicate quality observation: ${observation.checkId}/${observation.engine}`);
    cells.add(key);
  }
  return envelope.observations.map(observation => structuredClone(observation));
}
