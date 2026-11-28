const STATUSES = new Set(['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED', 'NOT_RUN', 'NOT_APPLICABLE']);
const ENVIRONMENT_KEYS = [
  'os',
  'arch',
  'node',
  'engineVersions',
  'viewportPolicy',
  'fontPolicy',
  'fixtureDigest',
  'buildMode',
  'cachePolicy',
  'toolVersions',
  'catalogDigest',
];
const safePath = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  !value.startsWith('/') &&
  !/^[a-z][a-z\d+.-]*:/i.test(value) &&
  !value.split(/[\\/]/).includes('..');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validateCatalog(catalog) {
  if (
    !object(catalog) ||
    catalog.schemaVersion !== 1 ||
    !Array.isArray(catalog.checks) ||
    catalog.checks.length === 0
  )
    throw new TypeError('Malformed or empty coverage catalog');
  const ids = new Set();
  for (const check of catalog.checks) {
    if (
      !object(check) ||
      typeof check.id !== 'string' ||
      !check.id.trim() ||
      ids.has(check.id) ||
      !['functional', 'journeys', 'accessibility', 'visual', 'performance', 'seo', 'human'].includes(
        check.area,
      ) ||
      !['route', 'flowId', 'state', 'sourceSuite', 'sourceCase'].every(
        key => typeof check[key] === 'string' && check[key].trim(),
      ) ||
      !check.route.startsWith('/') ||
      check.route.includes('?') ||
      check.route.includes('#') ||
      !Array.isArray(check.engines) ||
      !check.engines.length ||
      !check.engines.every(engine => typeof engine === 'string' && engine.trim()) ||
      typeof check.required !== 'boolean' ||
      typeof check.manual !== 'boolean' ||
      (check.applicability !== undefined &&
        (!check.id.startsWith('seo.jsonld.') ||
          !object(check.applicability) ||
          !Array.isArray(check.applicability.notApplicableReasons) ||
          !check.applicability.notApplicableReasons.length ||
          !check.applicability.notApplicableReasons.every(
            reason => typeof reason === 'string' && reason.trim(),
          ) ||
          new Set(check.applicability.notApplicableReasons).size !==
            check.applicability.notApplicableReasons.length))
    )
      throw new TypeError(`Malformed coverage check: ${check?.id ?? 'unknown'}`);
    ids.add(check.id);
  }
}

function validateObservation(observation, checks) {
  if (
    !object(observation) ||
    !checks.has(observation.checkId) ||
    typeof observation.engine !== 'string' ||
    !observation.engine.trim() ||
    !STATUSES.has(observation.status) ||
    !Array.isArray(observation.evidencePaths) ||
    !observation.evidencePaths.every(safePath) ||
    (observation.metrics !== null && !object(observation.metrics))
  )
    throw new TypeError('Malformed or unknown quality observation');
  const check = checks.get(observation.checkId);
  if (
    observation.status === 'NOT_APPLICABLE' &&
    !check.applicability?.notApplicableReasons.includes(observation.reason)
  ) {
    throw new TypeError(
      `NOT_APPLICABLE reason is not allowed by the reviewed policy for ${observation.checkId}`,
    );
  }
  if (
    observation.status === 'PASS'
      ? observation.reason !== null
      : typeof observation.reason !== 'string' || !observation.reason.trim()
  )
    throw new TypeError('Non-PASS observations require a reason');
}

function missingEnvironmentValue(environment) {
  const hasUnknown = value =>
    value === null ||
    value === undefined ||
    (Array.isArray(value) && value.some(hasUnknown)) ||
    (object(value) && Object.values(value).some(hasUnknown));
  return ENVIRONMENT_KEYS.some(key => !Object.hasOwn(environment, key) || hasUnknown(environment[key]));
}

export function buildQualityReport({ manifest, catalog, observations, environment }) {
  if (
    !object(manifest) ||
    typeof manifest.runId !== 'string' ||
    typeof manifest.sha !== 'string' ||
    typeof manifest.status !== 'string'
  )
    throw new TypeError('Malformed QA01 manifest');
  validateCatalog(catalog);
  if (!Array.isArray(observations) || !object(environment)) throw new TypeError('Malformed quality inputs');
  const checks = new Map(catalog.checks.map(check => [check.id, check]));
  const byCell = new Map();
  for (const observation of observations) {
    validateObservation(observation, checks);
    const check = checks.get(observation.checkId);
    if (!check.engines.includes(observation.engine))
      throw new TypeError(`Unexpected engine for ${observation.checkId}`);
    const key = `${observation.checkId}\0${observation.engine}`;
    if (byCell.has(key))
      throw new TypeError(`Duplicate quality observation: ${observation.checkId}/${observation.engine}`);
    byCell.set(key, observation);
  }
  const cells = catalog.checks.flatMap(check =>
    check.engines.map(engine => {
      const observation = byCell.get(`${check.id}\0${engine}`);
      const missingStatus = check.required ? 'UNVERIFIED' : 'NOT_RUN';
      return {
        checkId: check.id,
        area: check.area,
        route: check.route,
        flowId: check.flowId,
        state: check.state,
        engine,
        required: check.required,
        manual: check.manual,
        status: observation?.status ?? missingStatus,
        reason: observation
          ? observation.reason
          : check.required
            ? 'Required evidence is missing'
            : 'Optional check was not run',
        evidencePaths: observation?.evidencePaths ?? [],
        metrics: observation?.metrics ?? null,
      };
    }),
  );
  let coverageStatus;
  if (cells.some(cell => cell.status === 'CANCELLED')) coverageStatus = 'CANCELLED';
  else if (cells.some(cell => cell.status === 'FAIL')) coverageStatus = 'FAIL';
  else if (cells.some(cell => cell.status === 'BLOCKED')) coverageStatus = 'BLOCKED';
  else if (
    missingEnvironmentValue(
      Object.fromEntries(ENVIRONMENT_KEYS.map(key => [key, environment[key] ?? null])),
    ) ||
    cells.some(cell => ['UNVERIFIED', 'NOT_RUN'].includes(cell.status) && cell.required)
  )
    coverageStatus = 'UNVERIFIED';
  else coverageStatus = 'PASS';
  const findings = cells
    .filter(cell => !['PASS', 'NOT_RUN'].includes(cell.status))
    .map(cell => ({
      checkId: cell.checkId,
      severity: cell.status === 'FAIL' ? 'high' : cell.status === 'BLOCKED' ? 'medium' : 'low',
      kind: cell.manual ? 'human' : cell.status === 'UNVERIFIED' ? 'signal' : 'verified',
      summary: `${cell.area}: ${cell.status} (${cell.route}, ${cell.engine})`,
      suggestion: cell.reason,
      evidencePaths: cell.evidencePaths,
    }));
  const normalizedEnvironment = Object.fromEntries(
    ENVIRONMENT_KEYS.map(key => [key, environment[key] ?? null]),
  );
  return {
    schemaVersion: 1,
    runId: manifest.runId,
    sha: manifest.sha,
    environment: normalizedEnvironment,
    coreStatus: manifest.status,
    coverageStatus,
    cells,
    findings,
    comparability: { status: 'UNVERIFIED', reason: 'No prior report supplied', changes: [] },
  };
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (object(value))
    return `{${Object.keys(value)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

export function compareQualityReports({ previous, current }) {
  if (!object(previous) || !object(current) || !object(previous.environment) || !object(current.environment))
    return { status: 'UNVERIFIED', reason: 'Report or environment is missing', changes: [] };
  const hasUnknown = value =>
    value === null ||
    value === undefined ||
    (Array.isArray(value) && value.some(hasUnknown)) ||
    (object(value) && Object.values(value).some(hasUnknown));
  const missing = report =>
    ENVIRONMENT_KEYS.some(
      key => !Object.hasOwn(report.environment, key) || hasUnknown(report.environment[key]),
    );
  if (missing(previous) || missing(current))
    return { status: 'UNVERIFIED', reason: 'Environment metadata is incomplete', changes: [] };
  const differences = ENVIRONMENT_KEYS.filter(
    key => stable(previous.environment[key]) !== stable(current.environment[key]),
  );
  if (differences.length)
    return {
      status: 'UNVERIFIED',
      reason: `Incompatible environment: ${differences.join(', ')}`,
      changes: [],
    };
  if (previous.environment.catalogDigest !== current.environment.catalogDigest)
    return { status: 'UNVERIFIED', reason: 'Coverage catalog differs', changes: [] };
  const oldCells = new Map((previous.cells ?? []).map(cell => [`${cell.checkId}\0${cell.engine}`, cell]));
  const changes = (current.cells ?? []).flatMap(cell => {
    const old = oldCells.get(`${cell.checkId}\0${cell.engine}`);
    return old && old.status !== cell.status
      ? [{ checkId: cell.checkId, engine: cell.engine, from: old.status, to: cell.status }]
      : [];
  });
  return { status: 'COMPARABLE', reason: null, changes };
}
