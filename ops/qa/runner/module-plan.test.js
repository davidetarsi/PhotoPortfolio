import { describe, expect, it } from 'vitest';
import { CORE_SUITES } from '../../../scripts/qa/pipeline/suites.js';
import { buildModulePlan } from './module-plan.js';

const request = { schemaVersion: 1, runId: '00000000-0000-4000-8000-000000000001', sha: 'a'.repeat(40), profile: 'core' };
const capabilities = {
  schemaVersion: 1,
  source: { sha: request.sha, kind: 'git-checkout', clean: true },
  node: true, npm: true,
  chromium: { installed: true, sandbox: 'VERIFIED' },
  webkit: { installed: true, sandbox: 'VERIFIED' },
  workerRuntime: true, baselineApproved: true,
};

describe('buildModulePlan', () => {
  it('rejects missing, unknown, inconsistent and mismatched inputs', () => {
    expect(() => buildModulePlan()).toThrow();
    expect(() => buildModulePlan({ request, capabilities: { ...capabilities, extra: true } })).toThrow();
    expect(() => buildModulePlan({ request: { ...request, sha: 'b'.repeat(40) }, capabilities })).toThrow();
    expect(() => buildModulePlan({ request, capabilities: { ...capabilities, source: { sha: request.sha, kind: 'snapshot', clean: true } } })).toThrow();
  });

  it('uses the fixed core and extended suite sets without promoting supplemental modules', () => {
    const core = buildModulePlan({ request, capabilities });
    const extended = buildModulePlan({ request: { ...request, profile: 'extended' }, capabilities });
    expect(core.modules.filter(module => module.required).map(module => module.id)).toEqual(CORE_SUITES);
    expect(extended.modules.filter(module => module.required).map(module => module.id)).toEqual([...CORE_SUITES, 'visual', 'worker']);
    expect(extended.modules.filter(module => ['performance', 'seo'].includes(module.id)).every(module => !module.required)).toBe(true);
    expect(core.modules.find(module => module.id === 'visual')).toMatchObject({ eligibility: 'NOT_REQUESTED' });
    expect(core.modules.find(module => module.id === 'worker')).toMatchObject({ eligibility: 'NOT_REQUESTED' });
    expect(core).toMatchObject({ schemaVersion: 1, runId: request.runId, sha: request.sha, profile: 'core', kind: 'ADMISSION_ONLY', humanChecks: 'NOT_RUN' });
  });

  it('blocks missing and unverified prerequisites, including snapshot-only QX4/QX5', () => {
    const blocked = buildModulePlan({ request, capabilities: {
      ...capabilities,
      source: { sha: request.sha, kind: 'snapshot', clean: null },
      chromium: { installed: true, sandbox: 'UNVERIFIED' },
      webkit: { installed: false, sandbox: 'UNVERIFIED' },
      baselineApproved: false,
    } });
    const byId = Object.fromEntries(blocked.modules.map(module => [module.id, module]));
    expect(byId['browser-chromium'].eligibility).toBe('BLOCKED');
    expect(byId['browser-webkit'].eligibility).toBe('BLOCKED');
    expect(byId.visual.eligibility).toBe('NOT_REQUESTED');
    expect(byId.performance).toMatchObject({ eligibility: 'BLOCKED', required: false });
    expect(byId.seo).toMatchObject({ eligibility: 'BLOCKED', required: false });
    expect(byId.performance.reasons.join(' ')).toMatch(/real Git checkout/i);
    expect(byId.seo.reasons.join(' ')).toMatch(/real Git checkout/i);
  });

  it('requires baseline and all relevant runtimes for extended visual and worker modules', () => {
    const plan = buildModulePlan({
      request: { ...request, profile: 'extended' },
      capabilities: { ...capabilities, node: false, npm: false, workerRuntime: false, baselineApproved: false },
    });
    const byId = Object.fromEntries(plan.modules.map(module => [module.id, module]));
    expect(byId.visual).toMatchObject({ required: true, eligibility: 'BLOCKED' });
    expect(byId.visual.reasons.join(' ')).toMatch(/baseline/i);
    expect(byId.worker).toMatchObject({ required: true, eligibility: 'BLOCKED' });
    expect(byId.worker.reasons.join(' ')).toMatch(/node.*npm|npm.*node/i);
    expect(byId.build.reasons.join(' ')).toMatch(/node.*npm|npm.*node/i);
  });

  it('blocks performance for Chromium alone when all other prerequisites are ready', () => {
    for (const chromium of [
      { installed: false, sandbox: 'VERIFIED' },
      { installed: true, sandbox: 'UNVERIFIED' },
    ]) {
      const plan = buildModulePlan({ request, capabilities: { ...capabilities, chromium } });
      const performance = plan.modules.find(module => module.id === 'performance');
      expect(performance.eligibility).toBe('BLOCKED');
      expect(performance.reasons.join(' ')).toMatch(/chromium/i);
    }
  });

  it('blocks dirty checkout for supplemental performance and SEO independently', () => {
    const plan = buildModulePlan({ request, capabilities: { ...capabilities, source: { sha: request.sha, kind: 'git-checkout', clean: false } } });
    for (const id of ['performance', 'seo']) {
      expect(plan.modules.find(module => module.id === id).reasons.join(' ')).toMatch(/clean Git checkout/i);
    }
  });

  it('blocks worker when its runtime alone is unavailable', () => {
    const plan = buildModulePlan({ request: { ...request, profile: 'extended' }, capabilities: { ...capabilities, workerRuntime: false } });
    expect(plan.modules.find(module => module.id === 'worker')).toMatchObject({ required: true, eligibility: 'BLOCKED' });
    expect(plan.modules.find(module => module.id === 'worker').reasons).toEqual(['Worker runtime unavailable']);
  });
});
