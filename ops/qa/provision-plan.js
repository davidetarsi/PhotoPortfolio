import { createHash } from 'node:crypto';
import { validOperationalApproval } from './admin/approval.js';

const sha256 = /^[a-f0-9]{64}$/;
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function validRuntimeManifest(value) {
  return value && !Array.isArray(value) && Object.keys(value).length === 2
    && Object.hasOwn(value, 'schemaVersion') && Object.hasOwn(value, 'node') && value.schemaVersion === 1
    && value.node && !Array.isArray(value.node) && Object.keys(value.node).length === 2
    && Object.hasOwn(value.node, 'version') && Object.hasOwn(value.node, 'sha256')
    && typeof value.node.version === 'string' && semver.test(value.node.version)
    && typeof value.node.sha256 === 'string' && sha256.test(value.node.sha256);
}

function validReadiness(value) {
  const keys = ['schemaVersion', 'status', 'checkedAt', 'reasons', 'evidence'];
  const evidenceKeys = ['offsiteVerifiedAt', 'archiveSha256', 'recoveryConfirmed', 'maintenanceAccepted', 'postBootVerified'];
  return value && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
    && value.schemaVersion === 1 && ['PASS', 'BLOCKED'].includes(value.status)
    && typeof value.checkedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value.checkedAt)
    && Number.isFinite(Date.parse(value.checkedAt)) && Array.isArray(value.reasons) && value.reasons.every(reason => typeof reason === 'string')
    && value.evidence && !Array.isArray(value.evidence) && Object.keys(value.evidence).length === evidenceKeys.length
    && evidenceKeys.every(key => Object.hasOwn(value.evidence, key))
    && (value.evidence.offsiteVerifiedAt === null || (typeof value.evidence.offsiteVerifiedAt === 'string'
      && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value.evidence.offsiteVerifiedAt)
      && Number.isFinite(Date.parse(value.evidence.offsiteVerifiedAt))))
    && (value.evidence.archiveSha256 === null || (typeof value.evidence.archiveSha256 === 'string' && sha256.test(value.evidence.archiveSha256)))
    && ['recoveryConfirmed', 'maintenanceAccepted', 'postBootVerified'].every(key => typeof value.evidence[key] === 'boolean');
}

function buildOperations(runtimeManifest) {
  return [
    { id: 'controller-runtime', paths: ['/opt/portfolio-qa/controller', '/opt/portfolio-qa/runtime'], ownership: 'root', access: 'read-only' },
    { id: 'protected-state', paths: ['/var/lib/portfolio-qa/requests', '/var/lib/portfolio-qa/control'], ownership: 'root', access: 'controller-only' },
    { id: 'serial-lock', path: '/var/lib/portfolio-qa/control/runner.lock', ownership: 'root', concurrency: 1 },
    { id: 'workspaces', path: '/srv/portfolio-qa/workspaces', ownership: 'root', access: 'controller-only', perJobRootFilesystem: true },
    { id: 'final-results', path: '/var/lib/portfolio-qa/runs', ownership: 'root', access: 'controller-sealed' },
    { id: 'cache', path: '/var/cache/portfolio-qa', ownership: 'portfolio-qa' },
    { id: 'identity', name: 'portfolio-qa', login: false, sudo: false, docker: false },
    { id: 'phases', controllerRuntime: runtimeManifest.node.version, controllerReadOnly: true, prepare: { network: true, command: ['npm', 'ci', '--ignore-scripts'] }, test: { network: false } },
    { id: 'isolation', runtime: 'trusted-read-only', perJobRootFilesystem: true, outerController: ['recovery', 'quiet-check', 'artifact-validation', 'sealing'] },
    { id: 'resources', cpuQuota: '200%', memoryHigh: '2G', memoryMax: '3G', tasksMax: 256, runtimeMax: '45min', stopTimeout: '10s', killMode: 'control-group', restart: 'no', umask: '0077' },
  ];
}

export function buildProvisionPlan({ approval, readiness, runtimeManifest, now = new Date() } = {}) {
  if (!validRuntimeManifest(runtimeManifest)) throw new TypeError('Invalid runtime manifest');
  const schemaVersion = 1;
  const operations = buildOperations(runtimeManifest);
  const digestInput = { schemaVersion, operations, runtimeManifest };
  const planDigest = createHash('sha256').update(canonical(digestInput)).digest('hex');
  const blockers = [];
  if (!validOperationalApproval(approval)) blockers.push('OPERATIONAL_APPROVAL_INVALID');
  if (!validReadiness(readiness)) blockers.push('READINESS_MALFORMED');
  else {
    const checked = Date.parse(readiness.checkedAt);
    const clockValid = now instanceof Date && Number.isFinite(now.getTime());
    if (!clockValid) blockers.push('CLOCK_INVALID');
    else if (readiness.status !== 'PASS') blockers.push('READINESS_NOT_PASS');
    if (readiness.status === 'PASS') {
      if (readiness.reasons.length !== 0 || readiness.evidence.recoveryConfirmed !== true
        || readiness.evidence.maintenanceAccepted !== true || readiness.evidence.archiveSha256 === null
        || readiness.evidence.offsiteVerifiedAt === null
        || (validOperationalApproval(approval) && approval.maintenanceMode !== 'defer' && readiness.evidence.postBootVerified !== true)) {
        blockers.push('READINESS_PASS_INCONSISTENT');
      }
      if (clockValid && readiness.evidence.offsiteVerifiedAt !== null) {
        const offsiteAge = now.getTime() - Date.parse(readiness.evidence.offsiteVerifiedAt);
        if (offsiteAge < 0) blockers.push('OFFSITE_EVIDENCE_FUTURE');
        else if (offsiteAge > 24 * 60 * 60 * 1000) blockers.push('OFFSITE_EVIDENCE_STALE');
      }
    }
    if (clockValid && checked > now.getTime()) blockers.push('READINESS_FUTURE');
    else if (clockValid && now.getTime() - checked > 5 * 60 * 1000) blockers.push('READINESS_STALE');
  }
  if (validOperationalApproval(approval) && approval.planDigest !== planDigest) blockers.push('APPROVAL_DIGEST_MISMATCH');
  blockers.push('NATIVE_OWNERSHIP_UNVERIFIED', 'REMOTE_INSTALL_GATE_REQUIRED');
  return deepFreeze({ schemaVersion, operations, planDigest, blockers, executable: false });
}
