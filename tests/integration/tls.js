import { chmod, mkdtemp, realpath, rm } from 'node:fs/promises';
import { execFile as execFileCallback } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === '' ||
    (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  );
}

export async function createLocalTlsCertificate({ artifactRoot } = {}) {
  if (!artifactRoot)
    throw new Error('TLS certificate generation requires the artifact root for separation checks');

  const tempRoot = await realpath(os.tmpdir());
  const resolvedArtifactRoot = await realpath(artifactRoot);
  const directory = await mkdtemp(path.join(tempRoot, 'qa03-worker-tls-'));
  const keyPath = path.join(directory, 'key.pem');
  const certPath = path.join(directory, 'cert.pem');
  let closed = false;

  try {
    const resolvedDirectory = await realpath(directory);
    if (
      isWithin(resolvedArtifactRoot, resolvedDirectory) ||
      isWithin(resolvedDirectory, resolvedArtifactRoot)
    ) {
      throw new Error('TLS certificate directory must be separate from the artifact root');
    }
    await chmod(directory, 0o700);
    await execFile(
      'openssl',
      [
        'req',
        '-quiet',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-sha256',
        '-days',
        '2',
        '-subj',
        '/CN=qa03-worker.local',
        '-addext',
        'subjectAltName=IP:127.0.0.1,DNS:localhost',
        '-keyout',
        keyPath,
        '-out',
        certPath,
      ],
      { timeout: 15000, windowsHide: true, maxBuffer: 16 * 1024 },
    );
    await chmod(keyPath, 0o600);
    await chmod(certPath, 0o600);
  } catch {
    await rm(directory, { recursive: true, force: true });
    throw new Error('Could not create isolated QA TLS certificate');
  }

  return Object.freeze({
    directory,
    keyPath,
    certPath,
    async close() {
      if (closed) return;
      closed = true;
      await rm(directory, { recursive: true, force: true });
    },
  });
}
