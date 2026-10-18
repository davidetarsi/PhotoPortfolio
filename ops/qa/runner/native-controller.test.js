import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { main, parseNativeControllerArgs, runNativeController } from './native-controller.js';

const runId = '00000000-0000-4000-8000-000000000001';
describe('native controller entrypoint', () => {
  it('accepts exactly one UUID flag and rejects all extra arguments', () => {
    expect(parseNativeControllerArgs(['--run-id', runId])).toBe(runId);
    for (const args of [[], ['--run-id', runId, '--ready'], ['--run-id', '../bad'], ['--sha', 'a'.repeat(40)]]) {
      expect(() => parseNativeControllerArgs(args)).toThrow();
    }
  });

  it('returns BLOCKED without coordinating or launching when fixed native evidence is absent', async () => {
    let coordinated = 0;
    const result = await runNativeController(['--run-id', runId], {
      loadContext: async () => ({ runId, blockers: ['NATIVE_QA04_NOT_PASS'] }),
      coordinateRun: async () => { coordinated++; },
    });
    expect(result).toMatchObject({ status: 'BLOCKED', exitCode: 2, runId, reportPath: null });
    expect(coordinated).toBe(0);
  });

  it('prints only validated blocker codes for a blocked UUID, never the underlying reason text', async () => {
    let output = '';
    await main(['--run-id', runId], {
      loadContext: async () => ({ runId, blockers: ['NATIVE_QA04_NOT_PASS', 'password=not-for-output'] }),
    }, { write(value) { output += value; } });
    expect(JSON.parse(output)).toEqual({ status: 'BLOCKED', runId, reportPath: null, blockers: ['NATIVE_QA04_NOT_PASS'] });
    expect(output).not.toContain('password');
  });

  it('uses fixed traversable administrative parents in the on-demand candidate unit', async () => {
    const unit = await readFile(path.resolve('ops/qa/systemd/portfolio-qa-controller@.service'), 'utf8');
    expect(unit).toContain('ExecStart=/opt/portfolio-qa/runtime/bin/node /opt/portfolio-qa/controller/ops/qa/runner/native-controller.js --run-id %i');
    expect(unit).toContain('Slice=portfolio-qa.slice');
    expect(unit).toContain('ReadWritePaths=/var/lib/portfolio-qa/control\n');
    expect(unit).toContain('ReadWritePaths=/var/lib/portfolio-qa/runs\n');
    expect(unit).toContain('ReadWritePaths=/var/lib/portfolio-qa/jails\n');
    expect(unit).toContain('ReadWritePaths=/var/cache/portfolio-qa\n');
    expect(unit).toContain('ReadWritePaths=/srv/portfolio-qa/workspaces\n');
    expect(unit).not.toMatch(/ReadWritePaths=.*%i/);
    expect(unit).not.toContain('[Install]');
    expect(unit).not.toContain('WantedBy=');
    const slice = await readFile(path.resolve('ops/qa/systemd/portfolio-qa.slice'), 'utf8');
    expect(slice).toContain('CPUQuota=200%');
    expect(slice).toContain('MemoryHigh=2G');
    expect(slice).toContain('MemoryMax=3G');
    expect(slice).toContain('TasksMax=256');
    expect(slice).not.toContain('[Install]');
  });
});
