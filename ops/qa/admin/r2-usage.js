import { ListMultipartUploadsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';

const TARGET_BUCKET = 'vps-portfolio-qa-backups';
const REQUEST_LIMIT = 100;
const TIMEOUT_MS = 60_000;

const blocked = reason => Object.freeze({ status: 'BLOCKED', currentBytes: null, measuredAt: null, reason });

/** Read-only complete bucket usage probe. It never exposes keys or SDK error text. */
export async function measureR2Usage({ client, bucket, now = new Date(), signal, maxRequests = REQUEST_LIMIT } = {}) {
  if (!client || typeof client.send !== 'function' || bucket !== TARGET_BUCKET) return blocked('R2_CONFIGURATION_INVALID');
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return blocked('R2_CLOCK_INVALID');
  if (signal !== undefined && (!signal || typeof signal.addEventListener !== 'function'
    || typeof signal.removeEventListener !== 'function' || typeof signal.aborted !== 'boolean')) return blocked('R2_SIGNAL_INVALID');
  if (!Number.isInteger(maxRequests) || maxRequests < 1 || maxRequests > REQUEST_LIMIT) return blocked('R2_REQUEST_LIMIT_INVALID');
  const controller = new AbortController();
  if (signal?.aborted) return blocked('R2_ABORTED');
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  timeout.unref?.();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  let requests = 0;
  const send = async command => {
    if (controller.signal.aborted) throw new Error('R2_TIMEOUT');
    if (++requests > maxRequests) throw new Error('R2_REQUEST_LIMIT');
    let abortListener;
    const aborted = new Promise((_, reject) => {
      abortListener = () => reject(new Error('R2_TIMEOUT'));
      controller.signal.addEventListener('abort', abortListener, { once: true });
    });
    try {
      return await Promise.race([client.send(command, { abortSignal: controller.signal }), aborted]);
    } finally {
      controller.signal.removeEventListener('abort', abortListener);
    }
  };

  try {
    let bytes = 0;
    const keys = new Set();
    const continuationTokens = new Set();
    let continuationToken;
    while (true) {
      const input = { Bucket: bucket };
      if (continuationToken !== undefined) input.ContinuationToken = continuationToken;
      const page = await send(new ListObjectsV2Command(input));
      if (!page || typeof page.IsTruncated !== 'boolean'
        || (page.Contents !== undefined && !Array.isArray(page.Contents))
        || (page.IsTruncated && page.Contents === undefined)) return blocked('OBJECT_LIST_INVALID');
      for (const item of page.Contents ?? []) {
        if (!item || typeof item.Key !== 'string' || !Number.isSafeInteger(item.Size) || item.Size < 0 || keys.has(item.Key)) {
          return blocked('OBJECT_LIST_INVALID');
        }
        keys.add(item.Key);
        bytes += item.Size;
        if (!Number.isSafeInteger(bytes)) return blocked('OBJECT_SIZE_OVERFLOW');
      }
      if (!page.IsTruncated) break;
      const next = page.NextContinuationToken;
      if (typeof next !== 'string' || !next || continuationTokens.has(next)) return blocked('PAGINATION_INVALID');
      continuationTokens.add(next);
      continuationToken = next;
    }

    const uploadTokens = new Set();
    let keyMarker;
    let uploadIdMarker;
    while (true) {
      const input = { Bucket: bucket };
      if (keyMarker !== undefined) input.KeyMarker = keyMarker;
      if (uploadIdMarker !== undefined) input.UploadIdMarker = uploadIdMarker;
      const page = await send(new ListMultipartUploadsCommand(input));
      if (!page || typeof page.IsTruncated !== 'boolean'
        || (page.Uploads !== undefined && !Array.isArray(page.Uploads))
        || (page.IsTruncated && page.Uploads === undefined)) return blocked('MULTIPART_LIST_INVALID');
      if ((page.Uploads ?? []).length) return blocked('MULTIPART_PRESENT');
      if (!page.IsTruncated) break;
      const nextKey = page.NextKeyMarker;
      const nextUpload = page.NextUploadIdMarker;
      const marker = `${nextKey ?? ''}\u0000${nextUpload ?? ''}`;
      if ((!nextKey && !nextUpload) || uploadTokens.has(marker)) return blocked('PAGINATION_INVALID');
      uploadTokens.add(marker);
      keyMarker = nextKey;
      uploadIdMarker = nextUpload;
    }
    return Object.freeze({ status: 'PASS', currentBytes: bytes, measuredAt: now.toISOString(), reason: null });
  } catch (error) {
    const reason = controller.signal.aborted ? 'R2_TIMEOUT'
      : error?.message === 'R2_REQUEST_LIMIT' ? 'R2_REQUEST_LIMIT' : 'R2_REQUEST_FAILED';
    return blocked(reason);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}
