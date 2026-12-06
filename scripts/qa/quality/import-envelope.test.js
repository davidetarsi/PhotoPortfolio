import { describe, expect, it } from 'vitest';
import { importQualityEnvelope } from './import-envelope.js';

const environment = { os: 'darwin', engineVersions: { chromium: '155.0' }, fontPolicy: 'blocked' };
const observation = {
  checkId: 'performance-home',
  engine: 'chromium',
  status: 'UNVERIFIED',
  reason: 'font missing',
  evidencePaths: [],
  metrics: null,
};
const envelope = { schemaVersion: 1, sha: 'a'.repeat(40), environment, observations: [observation] };
const validArguments = { envelope, expectedSha: envelope.sha, expectedEnvironment: environment };

describe('importQualityEnvelope', () => {
  it('returns copies of valid observations bound to the expected SHA and environment', () => {
    expect(importQualityEnvelope(validArguments)).toEqual([observation]);
    expect(importQualityEnvelope(validArguments)).not.toBe(envelope.observations);
    const passing = { ...observation, status: 'PASS', reason: null };
    expect(
      importQualityEnvelope({ ...validArguments, envelope: { ...envelope, observations: [passing] } })[0]
        .status,
    ).toBe('PASS');
  });

  it('rejects a different SHA, environment, malformed observation, and duplicate cell', () => {
    expect(() => importQualityEnvelope({ ...validArguments, expectedSha: 'b'.repeat(40) })).toThrow(/SHA/i);
    expect(() =>
      importQualityEnvelope({
        ...validArguments,
        expectedEnvironment: { ...environment, fontPolicy: 'final' },
      }),
    ).toThrow(/environment/i);
    expect(() =>
      importQualityEnvelope({
        ...validArguments,
        envelope: { ...envelope, observations: [{ ...observation, evidencePaths: ['../secret'] }] },
      }),
    ).toThrow(/observation/i);
    expect(() =>
      importQualityEnvelope({
        ...validArguments,
        envelope: { ...envelope, observations: [observation, observation] },
      }),
    ).toThrow(/duplicate/i);
  });

  it('preserves UNVERIFIED observations when matching environment metadata is unknown', () => {
    const unknown = { ...environment, engineVersions: { chromium: null } };
    expect(
      importQualityEnvelope({
        envelope: { ...envelope, environment: unknown },
        expectedEnvironment: unknown,
        expectedSha: envelope.sha,
      }),
    ).toEqual([observation]);
  });
});
