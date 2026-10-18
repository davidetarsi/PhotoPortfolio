const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
function validateRequest(request) {
  const expected = ['schemaVersion', 'runId', 'sha', 'profile'];
  if (!request || typeof request !== 'object' || Array.isArray(request) || Object.keys(request).length !== expected.length
    || !expected.every(key => Object.hasOwn(request, key)) || request.schemaVersion !== 1 || typeof request.runId !== 'string' || !UUID.test(request.runId)
    || typeof request.sha !== 'string' || !/^[0-9a-f]{40}$/.test(request.sha) || !['core', 'extended'].includes(request.profile)) throw new TypeError('Invalid service-plan request');
}

/** Descriptive only: no unit is installed or executable until native gates are independently verified. */
export function buildServicePlan({ request } = {}) {
  validateRequest(request);
  const id = request.runId;
  const phases = ['prepare', 'test'].map(name => ({
    name,
    unitName: `portfolio-qa-${id}-${name}.service`,
    rootDirectory: `/var/lib/portfolio-qa/jails/${id}/${name}`,
    workingDirectory: '/workspace',
    argv: ['/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/controller/ops/qa/runner/worker.js', '--phase', name],
    identity: 'portfolio-qa',
    request: { source: `/var/lib/portfolio-qa/control/${id}/request.json`, target: '/request.json', access: 'read-only', owner: 0, mode: '0444' },
    mounts: [
      { source: '/usr', target: '/usr', access: 'read-only' },
      { source: '/bin', target: '/bin', access: 'read-only' },
      { source: '/lib', target: '/lib', access: 'read-only' },
      { source: '/lib64', target: '/lib64', access: 'read-only', optional: true },
      { source: '/opt/portfolio-qa/controller', target: '/opt/portfolio-qa/controller', access: 'read-only' },
      { source: '/opt/portfolio-qa/runtime', target: '/opt/portfolio-qa/runtime', access: 'read-only' },
      { source: `/srv/portfolio-qa/workspaces/${id}`, target: '/workspace', access: 'read-write' },
      { source: `/var/cache/portfolio-qa/${id}`, target: '/qa-cache', access: 'read-write' },
    ],
    network: { privateNetwork: true, prepareRegistryEgressEnforced: false },
    properties: {
      Type: 'exec', CPUQuota: '200%', MemoryHigh: '2G', MemoryMax: '3G', TasksMax: 256,
      RuntimeMaxSec: '45min', TimeoutStopSec: '10s', KillMode: 'control-group', Restart: 'no', UMask: '0077',
      NoNewPrivileges: true, ProtectSystem: 'strict', ProtectHome: true, PrivateTmp: true, PrivateDevices: true,
      ProtectProc: 'invisible', PrivateNetwork: true,
    },
  }));
  return deepFreeze({
    schemaVersion: 1,
    runId: id,
    executable: false,
    blockers: ['OUTER_CONTROLLER_BINDING_OPEN', 'REGISTRY_EGRESS_ENFORCEMENT_OPEN'],
    phases,
  });
}
