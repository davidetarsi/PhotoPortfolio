import { describe, expect, test, vi } from 'vitest';
import { deliverNotification } from './notify.js';

const event = { schemaVersion: 1, deliveryId: '00000000-0000-4000-8000-000000000001', runId: '00000000-0000-4000-8000-000000000002', sha: 'a'.repeat(40), status: 'PASS', protectedPath: '/var/lib/portfolio-qa/runs/00000000-0000-4000-8000-000000000002/report.md' };

describe('deliverNotification', () => {
  test('is disabled by default and does not infer consent from booleans', async () => {
    const sendImpl = vi.fn();
    expect(await deliverNotification({ event, sendImpl })).toMatchObject({ status: 'DISABLED' });
    expect(await deliverNotification({ event, policy: { enabled: true }, sendImpl })).toMatchObject({ status: 'DISABLED' });
    expect(sendImpl).not.toHaveBeenCalled();
  });

  test('uses only an explicit fake adapter with a minimized fixed-field payload', async () => {
    const sendImpl = vi.fn(async payload => ({ ok: true }));
    const result = await deliverNotification({ event: { ...event, deliveryId: '00000000-0000-4000-8000-000000000003' }, policy: { schemaVersion: 1, enabled: true, adapter: 'fake', maxAttempts: 2, timeoutMs: 1000 }, sendImpl });
    expect(result.status).toBe('DELIVERED_MOCK');
    expect(sendImpl).toHaveBeenCalledTimes(1);
    expect(sendImpl.mock.calls[0][0]).toEqual({ deliveryId: '00000000-0000-4000-8000-000000000003', runId: event.runId, sha: event.sha, status: 'PASS', protectedPath: event.protectedPath });
  });

  test('bounds retry, deduplicates successful delivery, and keeps report status independent', async () => {
    const sendImpl = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true });
    const policy = { schemaVersion: 1, enabled: true, adapter: 'fake', maxAttempts: 2, timeoutMs: 1000 };
    expect(await deliverNotification({ event, policy, sendImpl })).toMatchObject({ status: 'DELIVERED_MOCK', attempts: 2, runStatus: 'PASS' });
    expect((await deliverNotification({ event, policy, sendImpl })).status).toBe('DUPLICATE');
    expect(sendImpl).toHaveBeenCalledTimes(2);
  });

  test('does not retry or resend a fake delivery after an ambiguous timeout', async () => {
    const sendImpl = vi.fn(() => new Promise(() => {}));
    const timedEvent = { ...event, deliveryId: '00000000-0000-4000-8000-000000000007' };
    const policy = { schemaVersion: 1, enabled: true, adapter: 'fake', maxAttempts: 2, timeoutMs: 2 };
    const result = await deliverNotification({ event: timedEvent, sendImpl, policy });
    expect(result).toMatchObject({ status: 'UNVERIFIED', attempts: 1, runStatus: 'PASS' });
    expect(sendImpl).toHaveBeenCalledTimes(1);
    expect((await deliverNotification({ event: timedEvent, sendImpl, policy })).status).toBe('UNVERIFIED');
    expect(sendImpl).toHaveBeenCalledTimes(1);
  });

  test('does not retry or resend after a thrown or malformed unknown outcome', async () => {
    const policy = { schemaVersion: 1, enabled: true, adapter: 'fake', maxAttempts: 3, timeoutMs: 1000 };
    for (const [deliveryId, sendImpl] of [
      ['00000000-0000-4000-8000-000000000011', vi.fn(() => { throw new Error('unknown outcome after publish'); })],
      ['00000000-0000-4000-8000-000000000012', vi.fn(async () => ({ ok: 'false' }))],
    ]) {
      const delivery = { ...event, deliveryId };
      expect(await deliverNotification({ event: delivery, policy, sendImpl })).toMatchObject({ status: 'UNVERIFIED', attempts: 1 });
      expect(sendImpl).toHaveBeenCalledTimes(1);
      expect((await deliverNotification({ event: delivery, policy, sendImpl })).status).toBe('UNVERIFIED');
      expect(sendImpl).toHaveBeenCalledTimes(1);
    }
  });

  test('claims an in-flight delivery once across concurrent calls', async () => {
    let release;
    const sendImpl = vi.fn(() => new Promise(resolve => { release = resolve; }));
    const delivery = { ...event, deliveryId: '00000000-0000-4000-8000-000000000010' };
    const policy = { schemaVersion: 1, enabled: true, adapter: 'fake', maxAttempts: 2, timeoutMs: 1000 };
    const first = deliverNotification({ event: delivery, policy, sendImpl });
    await Promise.resolve();
    const second = await deliverNotification({ event: delivery, policy, sendImpl });
    release({ ok: true });
    expect(second.status).toBe('DUPLICATE');
    expect((await first).status).toBe('DELIVERED_MOCK');
    expect(sendImpl).toHaveBeenCalledTimes(1);
  });

  test('rejects unsafe paths, unknown fields, and malformed identities', async () => {
    const sendImpl = vi.fn();
    const policy = { schemaVersion: 1, enabled: true, adapter: 'fake', maxAttempts: 1, timeoutMs: 1000 };
    const result = await deliverNotification({ event: { ...event, protectedPath: '/var/lib/../etc/passwd' }, policy, sendImpl });
    expect(result.status).toBe('UNVERIFIED');
    expect((await deliverNotification({ event: { ...event, secret: 'synthetic' }, policy, sendImpl })).status).toBe('UNVERIFIED');
    expect((await deliverNotification({ event: { ...event, message: '<script>synthetic</script>', token: 'sk-test-synthetic-not-real' }, policy, sendImpl })).status).toBe('UNVERIFIED');
    expect(sendImpl).not.toHaveBeenCalled();
  });
});
