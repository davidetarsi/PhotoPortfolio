import { expect, test } from 'vitest';
import { mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createLocalTlsCertificate } from './tls.js';

test('creates private loopback TLS files outside artifacts and removes only its generated directory', async () => {
  const artifactRoot = await mkdtemp(path.join(os.tmpdir(), 'qa03-artifacts-'));
  let certificate;
  try {
    certificate = await createLocalTlsCertificate({ artifactRoot });
    expect(certificate.directory.startsWith(`${artifactRoot}${path.sep}`)).toBe(false);
    expect(
      (await realpath(certificate.directory)).startsWith(`${await realpath(os.tmpdir())}${path.sep}`),
    ).toBe(true);
    expect(path.basename(certificate.keyPath)).toBe('key.pem');
    expect(path.basename(certificate.certPath)).toBe('cert.pem');
    expect((await stat(certificate.directory)).mode & 0o777).toBe(0o700);
    expect((await stat(certificate.keyPath)).mode & 0o777).toBe(0o600);
    expect((await stat(certificate.certPath)).mode & 0o777).toBe(0o600);
    expect(await readFile(certificate.certPath, 'utf8')).toContain('BEGIN CERTIFICATE');
    expect(JSON.stringify(certificate)).not.toContain(await readFile(certificate.keyPath, 'utf8'));
  } finally {
    if (certificate) {
      await certificate.close();
      await expect(stat(certificate.directory)).rejects.toMatchObject({ code: 'ENOENT' });
    }
    await rm(artifactRoot, { recursive: true, force: true });
  }
});
