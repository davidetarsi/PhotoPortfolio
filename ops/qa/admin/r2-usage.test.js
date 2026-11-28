import { describe, expect, test } from 'vitest';
import { measureR2Usage } from './r2-usage.js';

describe('measureR2Usage', () => {
  test('sums all listed page sizes and confirms no multipart uploads', async () => {
    const responses = [
      { IsTruncated: true, NextContinuationToken: 'page-2', Contents: [{ Key: 'data/a', Size: 120 }] },
      { IsTruncated: false, Contents: [{ Key: 'data/b', Size: 80 }] },
      { IsTruncated: false, Uploads: [] },
    ];
    const commands = [];
    const result = await measureR2Usage({ client: { send: async command => { commands.push(command); return responses.shift(); } },
      bucket: 'vps-portfolio-qa-backups', now: new Date('2026-10-12T12:00:00Z') });
    expect(result).toEqual({ status: 'PASS', currentBytes: 200, measuredAt: '2026-10-12T12:00:00.000Z', reason: null });
    expect(commands.map(command => command.constructor.name)).toEqual(['ListObjectsV2Command', 'ListObjectsV2Command', 'ListMultipartUploadsCommand']);
    expect(commands[0].input).toEqual({ Bucket: 'vps-portfolio-qa-backups' });
    expect(commands[1].input).toMatchObject({ Bucket: 'vps-portfolio-qa-backups', ContinuationToken: 'page-2' });
  });

  test.each([
    ['multipart upload', [{ IsTruncated: false, Contents: [] }, { IsTruncated: false, Uploads: [{ Key: 'secret-key' }] }], 'MULTIPART_PRESENT'],
    ['repeated token', [{ IsTruncated: true, NextContinuationToken: 'x', Contents: [] }, { IsTruncated: true, NextContinuationToken: 'x', Contents: [] }], 'PAGINATION_INVALID'],
    ['malformed size', [{ IsTruncated: false, Contents: [{ Key: 'a', Size: -1 }] }], 'OBJECT_LIST_INVALID'],
  ])('blocks on %s', async (_label, responses, reason) => {
    const result = await measureR2Usage({ client: { send: async () => responses.shift() }, bucket: 'vps-portfolio-qa-backups', now: new Date('2026-10-12T12:00:00Z') });
    expect(result).toMatchObject({ status: 'BLOCKED', currentBytes: null, reason });
  });

  test('does not expose SDK error text and limits calls', async () => {
    const result = await measureR2Usage({ client: { send: async () => { throw new Error('https://signed.invalid/secret?sig=raw'); } }, bucket: 'vps-portfolio-qa-backups' });
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'R2_REQUEST_FAILED' });
    expect(JSON.stringify(result)).not.toContain('signed.invalid');
  });

  test('bounds aggregate SDK calls and returns a sanitized timeout category', async () => {
    let calls = 0;
    const limited = await measureR2Usage({ client: { send: async () => { calls += 1; return { IsTruncated: false, Contents: [] }; } },
      bucket: 'vps-portfolio-qa-backups', maxRequests: 1 });
    expect(limited).toMatchObject({ status: 'BLOCKED', reason: 'R2_REQUEST_LIMIT' });
    expect(calls).toBe(1);

    const controller = new AbortController();
    const pending = measureR2Usage({ client: { send: async (_command, options) => new Promise((_, reject) => {
      options.abortSignal.addEventListener('abort', () => reject(new Error('credential payload')), { once: true });
    }) }, bucket: 'vps-portfolio-qa-backups', signal: controller.signal });
    controller.abort();
    const timedOut = await pending;
    expect(timedOut).toMatchObject({ status: 'BLOCKED', reason: 'R2_TIMEOUT' });
    expect(JSON.stringify(timedOut)).not.toContain('credential');
  });

  test('accepts an empty complete object listing without a Contents field', async () => {
    const responses = [{ IsTruncated: false }, { IsTruncated: false }];
    const result = await measureR2Usage({ client: { send: async () => responses.shift() }, bucket: 'vps-portfolio-qa-backups' });
    expect(result).toMatchObject({ status: 'PASS', currentBytes: 0 });
  });

  test('blocks malformed cancellation signals without throwing', async () => {
    await expect(measureR2Usage({ client: { send: async () => ({ IsTruncated: false }) },
      bucket: 'vps-portfolio-qa-backups', signal: 'not-an-abort-signal' }))
      .resolves.toMatchObject({ status: 'BLOCKED', reason: 'R2_SIGNAL_INVALID' });
  });

  test('does not issue a request for a pre-aborted signal', async () => {
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    const result = await measureR2Usage({ client: { send: async () => { calls += 1; } },
      bucket: 'vps-portfolio-qa-backups', signal: controller.signal });
    expect(result).toMatchObject({ status: 'BLOCKED', reason: 'R2_ABORTED' });
    expect(calls).toBe(0);
  });
});
