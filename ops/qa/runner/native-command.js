const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROPERTIES = Object.freeze([
  'Type=exec', 'User=portfolio-qa', 'Slice=portfolio-qa.slice', 'CapabilityBoundingSet=', 'ProtectControlGroups=yes', 'MountAPIVFS=yes',
  'NoNewPrivileges=yes', 'ProtectSystem=strict', 'ProtectHome=yes', 'PrivateTmp=yes', 'PrivateDevices=yes',
  'ProtectProc=invisible', 'PrivateNetwork=yes', 'RemainAfterExit=yes', 'CPUQuota=200%', 'MemoryHigh=2G',
  'MemoryMax=3G', 'TasksMax=256', 'RuntimeMaxSec=45min', 'TimeoutStopSec=10s', 'KillMode=control-group',
  'Restart=no', 'UMask=0077',
]);

function validate({ request, phase } = {}) {
  const keys = ['schemaVersion', 'runId', 'sha', 'profile'];
  if (!request || typeof request !== 'object' || Array.isArray(request)
    || Object.keys(request).length !== keys.length || !keys.every(key => Object.hasOwn(request, key))
    || request.schemaVersion !== 1 || typeof request.runId !== 'string' || !UUID.test(request.runId)
    || typeof request.sha !== 'string' || !/^[0-9a-f]{40}$/.test(request.sha)
    || !['core', 'extended'].includes(request.profile) || !['prepare', 'test'].includes(phase)) {
    throw new TypeError('Invalid native command request or phase');
  }
}

/** Build fixed systemd-run argv only; this function never launches a unit. */
export function buildNativeCommand({ request, phase } = {}) {
  validate({ request, phase });
  const { runId } = request;
  const unit = `portfolio-qa-${runId}-${phase}.service`;
  const jail = `/var/lib/portfolio-qa/jails/${runId}/${phase}`;
  const binds = [
    ['/usr', '/usr'], ['/bin', '/bin'], ['/lib', '/lib'], ['/lib64', '/lib64'],
    ['/opt/portfolio-qa/controller', '/opt/portfolio-qa/controller'],
    ['/opt/portfolio-qa/runtime', '/opt/portfolio-qa/runtime'],
    [`/var/lib/portfolio-qa/control/${runId}/request.json`, '/request.json'],
    [`${jail}/gate`, '/gate'],
  ];
  const writableBinds = [
    [`/srv/portfolio-qa/workspaces/${runId}`, '/workspace'],
    [`/var/cache/portfolio-qa/${runId}`, '/qa-cache'],
  ];
  return Object.freeze([
    '/usr/bin/systemd-run', `--unit=${unit}`,
    `--property=RootDirectory=${jail}`, '--property=WorkingDirectory=/workspace',
    ...PROPERTIES.map(property => `--property=${property}`),
    `--property=BindReadOnlyPaths=${binds.map(([source, target]) => `${source}:${target}`).join(' ')}`,
    `--property=BindPaths=${writableBinds.map(([source, target]) => `${source}:${target}`).join(' ')}`,
    '--', '/opt/portfolio-qa/runtime/bin/node', '/opt/portfolio-qa/controller/ops/qa/runner/worker.js', '--phase', phase,
  ]);
}
