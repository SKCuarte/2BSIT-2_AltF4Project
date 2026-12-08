const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  assertLocalDevelopmentTarget,
  backupFilename,
  connectionConfig,
  parseRestoreArgs,
  pgDumpArgs,
  pgRestoreArgs,
} = require('./backup-restore');

const development = {
  DB_ENV: 'development',
  DB_HOST: 'localhost',
  DB_NAME: 'hope_dev',
  DB_USER: 'hope_app',
  DB_PASSWORD: 'local-password',
  DB_PORT: '5432',
  DB_SSL: 'false',
};

test('backup and restore accept only local development databases', () => {
  for (const host of ['localhost', '127.0.0.1', '::1', '[::1]']) {
    assert.doesNotThrow(() => assertLocalDevelopmentTarget(
      { ...development, DB_HOST: host },
      'hope_dev',
      'Restore',
    ));
  }

  for (const [changes, database, expected] of [
    [{ DB_ENV: 'production' }, 'hope_dev', /DB_ENV=development/],
    [{ DB_HOST: '' }, 'hope_dev', /DB_HOST/],
    [{ DB_HOST: 'db.dev.supabase.co' }, 'hope_dev', /local-only/],
    [{
      DB_HOST: 'dev.example.invalid',
      DB_ALLOWED_DEV_HOSTS: 'dev.example.invalid',
      DB_SSL: 'true',
      DB_CONFIRM_DEV_PROJECT: 'dev.example.invalid/hope_dev/hope_app',
    }, 'hope_dev', /local-only/],
    [{}, 'postgres', /DB_NAME/],
    [{}, 'hope', /DB_NAME/],
    [{}, 'bad name_dev', /lowercase letters/],
  ]) {
    assert.throws(
      () => assertLocalDevelopmentTarget({ ...development, ...changes }, database, 'Restore'),
      expected,
    );
  }
});

test('restore requires an explicit file, target, and matching destructive confirmation', () => {
  assert.deepEqual(parseRestoreArgs([
    '--target', 'hope_restore_dev',
    '--file', 'db/backups/hope_dev.dump',
    '--confirm', 'RESTORE hope_restore_dev',
  ]), {
    file: 'db/backups/hope_dev.dump',
    target: 'hope_restore_dev',
  });

  for (const [args, expected] of [
    [[], /requires --file/],
    [['--file', 'backup.dump'], /requires --file/],
    [['--file', 'backup.dump', '--target', 'hope_dev'], /requires --file/],
    [['--file', 'backup.dump', '--target', 'hope_dev', '--confirm', 'yes'], /pass --confirm/],
    [['--file', 'backup.dump', '--target', 'hope_dev', '--confirm', 'RESTORE hope_dev', '--other', 'x'], /Unknown restore option/],
    [['--file', 'backup.dump', '--file', 'other.dump', '--target', 'hope_dev', '--confirm', 'RESTORE hope_dev'], /only once/],
  ]) {
    assert.throws(() => parseRestoreArgs(args), expected);
  }
});

test('backup names include a timestamp and PostgreSQL passwords never appear in tool arguments', () => {
  const config = connectionConfig(development, 'hope_dev', 'Backup');
  const file = backupFilename('hope_dev', new Date('2026-12-08T01:02:03.004Z'));
  const dumpArgs = pgDumpArgs(config, 'hope_dev', `db/backups/${file}`);
  const restoreArgs = pgRestoreArgs(config, 'hope_restore_dev', `db/backups/${file}`);

  assert.match(file, /^hope_dev-2026-12-08T01-02-03-004Z\.dump$/);
  assert.ok(dumpArgs.includes('--format=custom'));
  assert.ok(dumpArgs.includes('--no-owner'));
  assert.ok(dumpArgs.includes('--no-acl'));
  assert.ok(restoreArgs.includes('--clean'));
  assert.ok(restoreArgs.includes('--single-transaction'));
  assert.ok(restoreArgs.includes('--exit-on-error'));
  assert.ok(!dumpArgs.includes(config.password));
  assert.ok(!restoreArgs.includes(config.password));
});
