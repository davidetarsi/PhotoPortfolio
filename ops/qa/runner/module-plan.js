import { CORE_SUITES } from '../../../scripts/qa/pipeline/suites.js';

const REQUEST_KEYS = ['schemaVersion', 'runId', 'sha', 'profile'];
const CAPABILITY_KEYS = ['schemaVersion', 'source', 'node', 'npm', 'chromium', 'webkit', 'workerRuntime', 'baselineApproved'];
const MODULES = Object.freeze([
  { id: 'unit' },
  { id: 'build' },
  { id: 'browser-chromium', engine: 'chromium' },
  { id: 'browser-webkit', engine: 'webkit' },
  { id: 'footer', engine: 'chromium' },
  { id: 'readiness-contract', engine: 'chromium' },
  { id: 'visual', visual: true },
  { id: 'worker', worker: true },
  { id: 'performance', performance: true },
  { id: 'seo', seo: true },
]);
const exact = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function validateInputs(request, capabilities) {
  if (!exact(request, REQUEST_KEYS) || request.schemaVersion !== 1
    || typeof request.runId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.runId)
    || typeof request.sha !== 'string' || !/^[0-9a-f]{40}$/.test(request.sha)
    || !['core', 'extended'].includes(request.profile)) throw new TypeError('Invalid module plan request');
  if (!exact(capabilities, CAPABILITY_KEYS) || capabilities.schemaVersion !== 1
    || !exact(capabilities.source, ['sha', 'kind', 'clean'])
    || typeof capabilities.source.sha !== 'string' || !/^[0-9a-f]{40}$/.test(capabilities.source.sha)
    || !['git-checkout', 'snapshot'].includes(capabilities.source.kind)
    || !(typeof capabilities.source.clean === 'boolean' || capabilities.source.clean === null)
    || (capabilities.source.kind === 'snapshot' && capabilities.source.clean !== null)
    || (capabilities.source.kind === 'git-checkout' && capabilities.source.clean === null)
    || typeof capabilities.node !== 'boolean' || typeof capabilities.npm !== 'boolean'
    || typeof capabilities.workerRuntime !== 'boolean' || typeof capabilities.baselineApproved !== 'boolean') {
    throw new TypeError('Invalid module plan capabilities');
  }
  for (const engine of ['chromium', 'webkit']) {
    const value = capabilities[engine];
    if (!exact(value, ['installed', 'sandbox']) || typeof value.installed !== 'boolean'
      || !['VERIFIED', 'UNVERIFIED'].includes(value.sandbox)) throw new TypeError(`Invalid ${engine} capability`);
  }
  if (capabilities.source.sha !== request.sha) throw new TypeError('Request SHA does not match observed source SHA');
}

function moduleReasons(module, capabilities) {
  const reasons = [];
  if (!capabilities.node) reasons.push('Node runtime unavailable');
  if (!capabilities.npm) reasons.push('npm runtime unavailable');
  const engines = module.visual ? ['chromium', 'webkit'] : module.performance ? ['chromium'] : module.engine ? [module.engine] : [];
  for (const engine of engines) {
    const capability = capabilities[engine];
    if (!capability.installed) reasons.push(`${engine} browser unavailable`);
    if (capability.sandbox !== 'VERIFIED') reasons.push(`${engine} sandbox is unverified`);
  }
  if (module.worker && !capabilities.workerRuntime) reasons.push('Worker runtime unavailable');
  if (module.visual && !capabilities.baselineApproved) reasons.push('Approved visual baseline unavailable');
  if (module.performance || module.seo) {
    if (capabilities.source.kind !== 'git-checkout') reasons.push('Requires a real Git checkout; source is a snapshot');
    else if (capabilities.source.clean !== true) reasons.push('Requires a clean Git checkout');
  }
  return reasons;
}

/** Describes local eligibility from explicit trusted-caller observations; it never probes or executes suites. */
export function buildModulePlan({ request, capabilities } = {}) {
  validateInputs(request, capabilities);
  const requiredSuites = request.profile === 'extended' ? [...CORE_SUITES, 'visual', 'worker'] : CORE_SUITES;
  return {
    schemaVersion: 1,
    runId: request.runId,
    sha: request.sha,
    profile: request.profile,
    kind: 'ADMISSION_ONLY',
    modules: MODULES.map(module => {
      const required = requiredSuites.includes(module.id);
      if (!required && (module.id === 'visual' || module.id === 'worker')) {
        return { id: module.id, required: false, eligibility: 'NOT_REQUESTED', reasons: [] };
      }
      const reasons = moduleReasons(module, capabilities);
      return { id: module.id, required, eligibility: reasons.length ? 'BLOCKED' : 'READY', reasons };
    }),
    humanChecks: 'NOT_RUN',
  };
}
