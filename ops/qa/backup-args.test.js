import { describe, expect, test } from 'vitest';
import { buildResticArgs } from './backup-args.js';

const destination = {
  id: 'test-r2',
  backend: 's3',
  repository: 's3:https://account.invalid.r2.cloudflarestorage.com/vps-portfolio-qa-backups',
  passwordFile: '/etc/portfolio-qa/restic-password',
  knownHostsFile: null,
};

const trusted = [destination];

describe('buildResticArgs', () => {
  test('builds fixed backup argv without a shell and validates the registered destination', () => {
    const result = buildResticArgs({ operation: 'backup', destination, trustedDestinations: trusted,
      archivePath: '/var/backups/vps/backup-20261011.tar.gz' });

    expect(result.file).toBe('restic');
    expect(result.argv).toEqual([
      '--repo', destination.repository,
      '--password-file', destination.passwordFile,
      'backup', '--tag', 'portfolio-qa-vps', '--json', '--',
      '/var/backups/vps/backup-20261011.tar.gz',
    ]);
    expect(result.shell).toBe(false);
  });

  test('rejects unregistered destinations, unsafe archive paths and restore escapes', () => {
    expect(() => buildResticArgs({ operation: 'backup', destination, trustedDestinations: [],
      archivePath: '/var/backups/vps/backup.tar.gz' })).toThrow(/registered/i);
    expect(() => buildResticArgs({ operation: 'backup', destination, trustedDestinations: trusted,
      archivePath: '/etc/shadow' })).toThrow(/archive/i);
    expect(() => buildResticArgs({ operation: 'restore', destination, trustedDestinations: trusted,
      snapshotId: 'latest', restoreTarget: '/tmp/elsewhere' })).toThrow(/snapshot|restore/i);
  });

  test('builds a separately tagged artifact export and constrains restore to its UUID root', () => {
    const artifactPath = '/var/lib/portfolio-qa-admin/delivery/123e4567-e89b-42d3-a456-426614174000/result.tar.gz';
    const backup = buildResticArgs({ operation: 'backup-artifact', destination, trustedDestinations: trusted, archivePath: artifactPath });
    const restore = buildResticArgs({ operation: 'restore', destination, trustedDestinations: trusted,
      snapshotId: 'abcdef123456', restoreTarget: '/var/lib/portfolio-qa-admin/restore/123e4567-e89b-42d3-a456-426614174000' });

    expect(backup.argv).toContain('portfolio-qa-artifact');
    expect(restore.argv).toContain('abcdef123456');
    expect(restore.argv).toContain('/var/lib/portfolio-qa-admin/restore/123e4567-e89b-42d3-a456-426614174000');
  });

  test('retention preview is dry-run only and isolated by tag', () => {
    const { argv } = buildResticArgs({ operation: 'retention-preview', destination,
      trustedDestinations: trusted, retentionDays: 30 });

    expect(argv).toContain('forget');
    expect(argv).toContain('--dry-run');
    expect(argv).toContain('--tag');
    expect(argv).toContain('portfolio-qa-vps');
    expect(argv).not.toContain('prune');
    expect(argv).not.toContain('unlock');
    expect(argv.join(' ')).not.toMatch(/--dry-run.*false/);
    expect(() => buildResticArgs({ operation: 'prune', destination, trustedDestinations: trusted })).toThrow(/operation/i);
    expect(() => buildResticArgs({ operation: 'retention-preview', destination,
      trustedDestinations: trusted, retentionDays: 7 })).toThrow(/30 days/i);
  });

  test('pins SFTP host key checks when that registered backend is selected', () => {
    const sftp = {
      id: 'test-sftp', backend: 'sftp', repository: 'sftp:backup@backup.invalid:/archives/portfolio',
      passwordFile: '/etc/portfolio-qa/restic-password', knownHostsFile: '/etc/portfolio-qa/known_hosts',
    };
    const { argv } = buildResticArgs({ operation: 'snapshots', destination: sftp, trustedDestinations: [sftp] });

    expect(argv.join(' ')).toContain('BatchMode=yes');
    expect(argv.join(' ')).toContain('StrictHostKeyChecking=yes');
    expect(argv.join(' ')).not.toContain('StrictHostKeyChecking=no');
  });

  test.each(['/etc/portfolio-qa/../restic-password', '/etc/portfolio-qa/nested/../restic-password'])
    ('rejects non-canonical password paths: %s', passwordFile => {
      const unsafe = { ...destination, passwordFile };
      expect(() => buildResticArgs({ operation: 'backup', destination: unsafe,
        trustedDestinations: [unsafe], archivePath: '/var/backups/vps/backup.tgz' })).toThrow();
    });

  test('rejects non-canonical SFTP known_hosts path', () => {
    const sftp = { id: 'remote', backend: 'sftp', repository: 'sftp:backup@host.invalid:/backup/qa',
      passwordFile: destination.passwordFile, knownHostsFile: '/etc/portfolio-qa/../known_hosts' };
    expect(() => buildResticArgs({ operation: 'backup', destination: sftp, trustedDestinations: [sftp],
      archivePath: '/var/backups/vps/backup.tgz' })).toThrow();
  });
});
