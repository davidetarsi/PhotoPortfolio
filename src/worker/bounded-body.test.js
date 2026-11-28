import { describe, expect, it, vi } from 'vitest';
import { readBoundedBody } from './bounded-body.js';

const req = body =>
  new Request('https://x.dev/api/contact', {
    method: 'POST',
    body,
    duplex: 'half',
    headers: { 'Content-Type': 'application/json' },
  });

describe('readBoundedBody', () => {
  it('accepts exactly the configured byte limit', async () => {
    const bytes = await readBoundedBody(req('12345678'), { maxBytes: 8 });
    expect(bytes).toHaveLength(8);
  });

  it('counts encoded bytes and cancels as soon as a later chunk exceeds the limit', async () => {
    const cancel = vi.fn();
    const request = req(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('1234'));
          controller.enqueue(new TextEncoder().encode('56789'));
          controller.enqueue(new TextEncoder().encode('unread'));
        },
        cancel,
      }),
    );
    await expect(readBoundedBody(request, { maxBytes: 8 })).rejects.toMatchObject({ code: 'TOO_LARGE' });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('converts stream failures into a bounded body error', async () => {
    const request = req(
      new ReadableStream({
        start(controller) {
          controller.error(new Error('private stream detail'));
        },
      }),
    );
    await expect(readBoundedBody(request)).rejects.toMatchObject({ code: 'INVALID_BODY' });
  });

  it('cancels a stream that exceeds the total read timeout', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const request = req(new ReadableStream({ cancel }));
    const reading = readBoundedBody(request, { timeoutMs: 50 });
    const rejected = expect(reading).rejects.toMatchObject({ code: 'BODY_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(50);
    await rejected;
    expect(cancel).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
