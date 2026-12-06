import { expect, test } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, symlink, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildPilotArgv } from './sandbox.js';
import { renderUsernsProfile, USERNS_PROFILE, USERNS_BROWSER_EXE } from './apparmor-policy.js';

const request = {
  mode: 'prepare',
  runId: '00000000-0000-4000-8000-000000000001',
  sha: 'a'.repeat(40),
  stageRoot: '/var/tmp/portfolio-qa-pilot.A1b2C3d4',
};

test.each([
  ['non-string mode', { mode: 1 }],
  ['invalid run id', { runId: 'not-a-uuid' }],
  ['invalid SHA', { sha: 'z'.repeat(40) }],
  ['unsupported mode', { mode: 'shell' }],
  ['path traversal', { stageRoot: '/var/tmp/portfolio-qa-pilot.A1b2C3d4/../outside' }],
  ['spaces', { stageRoot: '/var/tmp/portfolio-qa-pilot.A1b2C3d4 space' }],
  ['non-canonical path', { stageRoot: '/var/tmp/portfolio-qa-pilot.A1b2C3d4/.' }],
  ['extra command fields', { command: ['/bin/sh'] }],
])('rejects %s before producing argv', (_name, override) => {
  expect(() => buildPilotArgv({ ...request, ...override })).toThrow();
});

test('builds a fixed prepare unit with only the fixed runner command and mounts', () => {
  const argv = buildPilotArgv(request);
  expect(argv[0]).toBe('/usr/bin/systemd-run');
  expect(argv).toContain('--unit=portfolio-qa-pilot-00000000-0000-4000-8000-000000000001-prepare');
  expect(argv).toContain('--property=DynamicUser=yes');
  expect(argv).toContain('--property=User=qa-pilot');
  expect(argv).toContain('--property=RootDirectory=/var/tmp/portfolio-qa-pilot.A1b2C3d4/root');
  expect(argv).toContain('--property=StateDirectory=portfolio-qa-pilot-00000000-0000-4000-8000-000000000001');
  expect(argv).toContain('--property=StateDirectoryMode=0700');
  expect(argv).toContain('--property=PrivateNetwork=no');
  expect(argv.at(-8)).toBe('/runtime/bin/node');
  expect(argv.slice(-8)).toEqual(['/runtime/bin/node', '/input/ops/qa/pilot/runner.js', '--mode', 'prepare', '--run-id', request.runId, '--sha', request.sha]);
  expect(argv).not.toContain('--collect');
  expect(argv).not.toContain('bash');
});

test('run unit is private-networked and does not bind host resolver or certificates', () => {
  const argv = buildPilotArgv({ ...request, mode: 'run' });
  expect(argv).toContain('--property=PrivateNetwork=yes');
  expect(argv.find(value => value.startsWith('--property=BindReadOnlyPaths='))).not.toMatch(/\/etc\/resolv\.conf|\/etc\/ssl\/certs/);
  expect(argv).toContain('--mode');
  expect(argv).toContain('run');
});

test.each(['prepare-chromium', 'canary-chromium', 'run-chromium'])('%s uses the fixed chromium runner command', mode => {
  const argv = buildPilotArgv({ ...request, mode });
  expect(argv.slice(-8)).toEqual(['/runtime/bin/node', '/input/ops/qa/pilot/chromium.js', '--mode', mode, '--run-id', request.runId, '--sha', request.sha]);
  expect(argv).toContain(`--unit=portfolio-qa-pilot-${request.runId}-${mode}`);
  expect(argv).toContain(`--property=StateDirectory=portfolio-qa-pilot-${request.runId}`);
  expect(argv.find(value => value.startsWith('--property=Environment='))).toContain('QA_BROWSER_CHANNEL=');
  const mounts = argv.find(value => value.startsWith('--property=BindReadOnlyPaths=')).slice('--property=BindReadOnlyPaths='.length);
  if (mode === 'prepare-chromium') {
    expect(argv.find(value => value.startsWith('--property=Environment='))).toContain(`PLAYWRIGHT_BROWSERS_PATH=/var/lib/portfolio-qa-pilot-${request.runId}/browsers`);
    expect(argv).toContain('--property=PrivateNetwork=no');
    expect(mounts).toContain('/etc/ssl/certs');
    expect(mounts).toContain('/etc/resolv.conf');
  } else {
    expect(argv.find(value => value.startsWith('--property=Environment='))).toContain('PLAYWRIGHT_BROWSERS_PATH=/browsers');
    expect(argv).toContain('--property=PrivateNetwork=yes');
    expect(mounts).toContain(`/var/lib/private/portfolio-qa-pilot-${request.runId}/browsers:/browsers`);
    expect(argv).toContain('--property=ReadOnlyPaths=/var/lib/portfolio-qa-pilot-' + request.runId + '/browsers');
    expect(mounts).not.toMatch(/\/etc\/resolv\.conf|\/etc\/ssl\/certs/);
  }
});

test('policy accepts no job-defined attachment or unconfined service', () => {
  const profile = renderUsernsProfile();
  expect(profile).toContain(`profile ${USERNS_PROFILE} ${USERNS_BROWSER_EXE} flags=(unconfined)`);
  expect(profile).toContain('  userns,\n');
  expect(profile).not.toMatch(/\*|local\/|capability|chroot_relative|attach_disconnected/);
  const argv = buildPilotArgv({ ...request, mode: 'canary-chromium-userns' });
  expect(argv).toContain('--property=PrivateNetwork=yes');
  expect(argv).toContain('--property=NoNewPrivileges=yes');
  expect(argv.some(arg => arg.startsWith('--property=AppArmorProfile='))).toBe(false);
});

test('reuse mode mounts only the fixed runtime readonly at its guest path', () => {
  const argv = buildPilotArgv({ ...request, mode: 'prepare-chromium-reuse' });
  const mounts = argv.find(value => value.startsWith('--property=BindReadOnlyPaths=')).slice('--property=BindReadOnlyPaths='.length);
  expect(mounts).toContain('/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243:/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243');
  expect(argv.find(value => value.startsWith('--property=Environment='))).toContain('PLAYWRIGHT_BROWSERS_PATH=/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243');
  expect(argv).toContain('--property=PrivateNetwork=no');
  expect(argv).not.toContain('--property=AppArmorProfile=portfolio-qa-chromium-1243');
});

test.each(['canary-chromium-userns', 'run-chromium-userns'])('%s cannot select an attachment path or profile', mode => {
  const argv = buildPilotArgv({ ...request, mode });
  const mounts = argv.find(value => value.startsWith('--property=BindReadOnlyPaths=')).slice('--property=BindReadOnlyPaths='.length);
  expect(mounts).toContain('/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243:/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243');
  expect(argv.find(value => value.startsWith('--property=Environment='))).toContain('PLAYWRIGHT_BROWSERS_PATH=/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243');
  expect(argv).toContain('--property=ReadOnlyPaths=/opt/portfolio-qa/browsers/playwright-1.63.0-chromium-1243');
  expect(argv).not.toContain('--property=AppArmorProfile=portfolio-qa-chromium-1243');
  expect(argv).toContain('--property=PrivateNetwork=yes');
});

test('prepare argv includes the fixed systemd resource and read-only mount policy', () => {
  const argv = buildPilotArgv(request);
  for (const property of [
    'Type=exec', 'UMask=0077', 'NoNewPrivileges=yes', 'CapabilityBoundingSet=', 'ProtectSystem=strict',
    'ProtectHome=yes', 'PrivateTmp=yes', 'PrivateDevices=yes', 'ProtectProc=invisible', 'ProcSubset=pid',
    'MountAPIVFS=yes', 'KillMode=control-group', 'MemoryHigh=2G', 'MemoryMax=3G', 'CPUQuota=200%',
    'TasksMax=256', 'RuntimeMaxSec=20min', 'TimeoutStopSec=10s', 'Restart=no',
    'StandardOutput=null', 'StandardError=null',
  ]) expect(argv).toContain(`--property=${property}`);
  const mounts = argv.find(value => value.startsWith('--property=BindReadOnlyPaths='));
  for (const mount of ['/usr', '/bin', '/lib', '/lib64', `${request.stageRoot}/runtime:/runtime`, `${request.stageRoot}/source:/input`, '/etc/ssl/certs', '/etc/resolv.conf']) expect(mounts).toContain(mount);
  expect(argv).not.toContain('--collect');
});

test('rejects a symlink at the exact stage-root path', async () => {
  const suffix = randomBytes(4).toString('hex');
  const stageRoot = `/var/tmp/portfolio-qa-pilot.${suffix}`;
  const target = await mkdtemp(path.join(os.tmpdir(), 'qa05-pilot-stage-'));
  try {
    await symlink(target, stageRoot, 'dir');
    expect(() => buildPilotArgv({ ...request, stageRoot })).toThrow(/symlink|canonical/i);
  } finally {
    await unlink(stageRoot).catch(() => {});
    await rm(target, { recursive: true, force: true });
  }
});
