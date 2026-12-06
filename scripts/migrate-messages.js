// One-shot: moves contact messages out of the public photo bucket.
// Until the 28/11/2026 hotfix the form stored them in BUCKET, which is served publicly.
// Usage: npm run migrate:messages                  → lists what would move, changes nothing
//        npm run migrate:messages -- --copy        → copies into the private bucket and verifies
//        npm run migrate:messages -- --copy --delete-source
//                                                  → as above, then deletes the public copies,
//                                                    only if every copy was verified
import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { fileURLToPath } from 'url';

export const MESSAGES_PREFIX = '_messages/';

/**
 * Moves every object under `_messages/` from `source` to `target`.
 * Copies are verified byte for byte before anything is deleted: a partial run
 * leaves the public copies in place and can simply be run again.
 * @param {{source: object, target: object, copy?: boolean, deleteSource?: boolean, log?: Function}} options
 *   `source` and `target` expose list(prefix), get(key), put(key, body, contentType), delete(key).
 * @returns {Promise<{found: number, copied: number, verified: number, deleted: number, failed: string[]}>}
 */
export async function migrateMessages({
  source,
  target,
  copy = false,
  deleteSource = false,
  log = () => {},
}) {
  if (deleteSource && !copy) throw new Error('--delete-source requires --copy');
  const keys = await source.list(MESSAGES_PREFIX);
  const report = { found: keys.length, copied: 0, verified: 0, deleted: 0, failed: [] };
  if (!copy) {
    for (const key of keys) log(`would move ${key}`);
    return report;
  }

  for (const key of keys) {
    try {
      const original = await source.get(key);
      await target.put(key, original.body, original.contentType);
      report.copied += 1;
      const copied = await target.get(key);
      if (!copied || copied.body !== original.body) throw new Error('copy differs from original');
      report.verified += 1;
    } catch (error) {
      report.failed.push(key);
      log(`failed ${key}: ${error.message}`);
    }
  }

  if (deleteSource && report.failed.length === 0 && report.verified === keys.length) {
    for (const key of keys) {
      await source.delete(key);
      report.deleted += 1;
    }
  }
  return report;
}

function s3Adapter(s3, bucket) {
  return {
    async list(prefix) {
      const keys = [];
      let token;
      do {
        const page = await s3.send(
          new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
        );
        for (const object of page.Contents ?? []) keys.push(object.Key);
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
      return keys;
    },
    async get(key) {
      try {
        const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return { body: await object.Body.transformToString(), contentType: object.ContentType };
      } catch (error) {
        if (error?.name === 'NoSuchKey') return null;
        throw error;
      }
    },
    put: (key, body, contentType) =>
      s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType ?? 'application/json',
        }),
      ),
    delete: key => s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })),
  };
}

async function main() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PRIVATE_BUCKET_NAME } =
    process.env;
  if (
    !R2_ACCOUNT_ID ||
    !R2_ACCESS_KEY_ID ||
    !R2_SECRET_ACCESS_KEY ||
    !R2_BUCKET_NAME ||
    !R2_PRIVATE_BUCKET_NAME
  ) {
    console.error(
      'Missing R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME or R2_PRIVATE_BUCKET_NAME in .env',
    );
    process.exit(1);
  }
  if (R2_BUCKET_NAME === R2_PRIVATE_BUCKET_NAME) {
    console.error('R2_PRIVATE_BUCKET_NAME must differ from R2_BUCKET_NAME');
    process.exit(1);
  }
  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  const args = process.argv.slice(2);
  const report = await migrateMessages({
    source: s3Adapter(s3, R2_BUCKET_NAME),
    target: s3Adapter(s3, R2_PRIVATE_BUCKET_NAME),
    copy: args.includes('--copy'),
    deleteSource: args.includes('--delete-source'),
    log: line => console.log(line),
  });
  console.log(JSON.stringify(report));
  if (report.failed.length > 0) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
