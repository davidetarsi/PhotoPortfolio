import { lstatSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { USERNS_BROWSER_ROOT } from './apparmor-policy.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/;
const STAGE = /^\/var\/tmp\/portfolio-qa-pilot\.[A-Za-z0-9]{8}$/;

function validateRequest({ mode, runId, sha, stageRoot }) {
  if (typeof mode !== 'string' || !['prepare', 'run', 'prepare-chromium', 'canary-chromium', 'run-chromium', 'prepare-chromium-reuse', 'canary-chromium-userns', 'run-chromium-userns'].includes(mode)) throw new TypeError('Invalid pilot mode');
  if (typeof runId !== 'string' || !UUID.test(runId)) throw new TypeError('Invalid pilot run ID');
  if (typeof sha !== 'string' || !SHA.test(sha)) throw new TypeError('Invalid pilot SHA');
  if (typeof stageRoot !== 'string' || !STAGE.test(stageRoot) || path.resolve(stageRoot) !== stageRoot) throw new TypeError('Invalid or non-canonical pilot stage root');
  try {
    const stat = lstatSync(stageRoot);
    if (stat.isSymbolicLink() || !stat.isDirectory() || realpathSync(stageRoot) !== stageRoot) throw new TypeError('Pilot stage root must be a canonical directory, not a symlink');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function buildPilotArgv(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) throw new TypeError('Pilot request must be an object');
  if (Object.keys(request).length !== 4 || !['mode', 'runId', 'sha', 'stageRoot'].every(key => Object.hasOwn(request, key))) throw new TypeError('Pilot request has unknown or missing fields');
  validateRequest(request);
  const { mode, runId, sha, stageRoot } = request;
  const unit = `portfolio-qa-pilot-${runId}-${mode}`;
  const stateDirectory = `portfolio-qa-pilot-${runId}`;
  const reuse = mode === 'prepare-chromium-reuse' || mode.endsWith('-chromium-userns');
  const prepare = mode === 'prepare' || mode === 'prepare-chromium' || mode === 'prepare-chromium-reuse';
  const chromium = mode.endsWith('-chromium') || reuse;
  const browserPath = prepare ? `/var/lib/${stateDirectory}/browsers` : '/browsers';
  const mounts = ['/usr', '/bin', '/lib', '/lib64', `${stageRoot}/runtime:/runtime`, `${stageRoot}/source:/input`];
  if (prepare) mounts.push('/etc/ssl/certs', '/etc/resolv.conf');
  if (reuse) mounts.push(`${USERNS_BROWSER_ROOT}:${USERNS_BROWSER_ROOT}`);
  else if (chromium && !prepare) mounts.push(`/var/lib/private/${stateDirectory}/browsers:/browsers`);
  const argv = [
    '/usr/bin/systemd-run', '--wait', `--unit=${unit}`,
    '--property=Type=exec', '--property=DynamicUser=yes', '--property=User=qa-pilot',
    `--property=RootDirectory=${stageRoot}/root`, `--property=StateDirectory=${stateDirectory}`,
    '--property=StateDirectoryMode=0700', '--property=UMask=0077', '--property=NoNewPrivileges=yes',
    '--property=CapabilityBoundingSet=', '--property=ProtectSystem=strict', '--property=ProtectHome=yes',
    '--property=PrivateTmp=yes', '--property=PrivateDevices=yes', '--property=ProtectProc=invisible',
    '--property=ProcSubset=pid', '--property=MountAPIVFS=yes', '--property=KillMode=control-group',
    '--property=MemoryHigh=2G', '--property=MemoryMax=3G', '--property=CPUQuota=200%',
    '--property=TasksMax=256', '--property=RuntimeMaxSec=20min', '--property=TimeoutStopSec=10s',
    '--property=Restart=no', '--property=StandardOutput=null', '--property=StandardError=null',
    ...(chromium ? [`--property=Environment=HOME=/var/lib/${stateDirectory}/home TMPDIR=/var/lib/${stateDirectory}/tmp PLAYWRIGHT_BROWSERS_PATH=${reuse ? USERNS_BROWSER_ROOT : browserPath} QA_BROWSER_CHANNEL=`] : []),
    `--property=BindReadOnlyPaths=${mounts.join(' ')}`,
    ...(chromium && !prepare ? [`--property=ReadOnlyPaths=${reuse ? USERNS_BROWSER_ROOT : `/var/lib/${stateDirectory}/browsers`}`] : []),
    `--property=PrivateNetwork=${mode === 'run' || chromium && !prepare ? 'yes' : 'no'}`,
    '--', '/runtime/bin/node', `/input/ops/qa/pilot/${chromium ? 'chromium' : 'runner'}.js`, '--mode', mode,
    '--run-id', runId, '--sha', sha,
  ];
  return argv;
}
