const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const dotenv = require('dotenv');
const { assertMigrationSafety } = require('./db');

const root = path.resolve(__dirname, '../..');
const backupDirectory = path.join(root, 'db', 'backups');
const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

dotenv.config({ path: path.join(root, '.env') });

function required(env, name) {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env and set the database connection values.`);
  }
  return value;
}

function assertLocalDevelopmentTarget(env, database, operation) {
  const host = required(env, 'DB_HOST').toLowerCase();
  if (!localHosts.has(host)) {
    throw new Error(`${operation} refused: backups and restores are local-only; hosted, shared, and Production targets are not allowed.`);
  }

  try {
    assertMigrationSafety({ ...env, DB_NAME: database });
  } catch (error) {
    throw new Error(`${operation} refused: ${error.message.replace(/^Migration refused:\s*/, '')}`);
  }

  if (!/^[a-z0-9_][a-z0-9_-]{0,62}$/.test(database)) {
    throw new Error(`${operation} refused: database names must use lowercase letters, numbers, underscores, or hyphens.`);
  }
}

function connectionConfig(env, database, operation) {
  assertLocalDevelopmentTarget(env, database, operation);

  const port = Number(env.DB_PORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${operation} refused: DB_PORT must be an integer from 1 to 65535.`);
  }

  const ssl = env.DB_SSL || 'false';
  if (!['true', 'false'].includes(ssl)) {
    throw new Error(`${operation} refused: DB_SSL must be true or false.`);
  }

  return {
    host: env.DB_HOST === '[::1]' ? '::1' : env.DB_HOST,
    port,
    user: required(env, 'DB_USER'),
    password: required(env, 'DB_PASSWORD'),
    ssl,
  };
}

function timestamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function backupFilename(database, date = new Date(), suffix = '') {
  return `${database}-${timestamp(date)}${suffix}.dump`;
}

async function reserveBackupPath(database) {
  await fs.mkdir(backupDirectory, { recursive: true, mode: 0o700 });
  const createdAt = new Date();

  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const suffix = attempt === 0 ? '' : `-${attempt}`;
    const file = path.join(backupDirectory, backupFilename(database, createdAt, suffix));
    try {
      const handle = await fs.open(file, 'wx', 0o600);
      await handle.close();
      return file;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }

  throw new Error('Could not allocate a unique timestamped backup filename.');
}

async function toolEnvironment(config) {
  const env = { ...process.env };
  delete env.DB_PASSWORD;
  delete env.DB_ADMIN_PASSWORD;
  delete env.DATABASE_URL;
  delete env.SUPABASE_SECRET_KEY;
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  env.PGHOST = config.host;
  env.PGPORT = String(config.port);
  env.PGUSER = config.user;
  env.PGPASSWORD = config.password;
  env.PGSSLMODE = config.ssl === 'true' ? 'verify-full' : 'disable';

  if (config.ssl === 'true') {
    const rootCertificate = path.join(root, 'supabase-dev-ca.crt');
    try {
      await fs.access(rootCertificate);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error('DB_SSL=true requires the repository development CA file supabase-dev-ca.crt.');
      }
      throw error;
    }
    env.PGSSLROOTCERT = rootCertificate;
  } else {
    delete env.PGSSLROOTCERT;
  }

  return env;
}

function connectionArgs(config) {
  return [
    '--host', config.host,
    '--port', String(config.port),
    '--username', config.user,
    '--no-password',
  ];
}

function pgDumpArgs(config, database, file) {
  return [
    ...connectionArgs(config),
    '--format=custom',
    '--no-owner',
    '--no-acl',
    '--file', file,
    '--dbname', database,
  ];
}

function pgRestoreArgs(config, database, file) {
  return [
    ...connectionArgs(config),
    '--clean',
    '--if-exists',
    '--single-transaction',
    '--exit-on-error',
    '--no-owner',
    '--no-acl',
    '--dbname', database,
    file,
  ];
}

function parseRestoreArgs(args) {
  const options = {};
  const allowed = new Set(['--file', '--target', '--confirm']);

  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!allowed.has(flag)) {
      throw new Error(`Unknown restore option: ${flag || '(empty)'}`);
    }
    if (Object.prototype.hasOwnProperty.call(options, flag)) {
      throw new Error(`Restore option ${flag} must be provided only once.`);
    }
    if (!value || value.startsWith('--')) {
      throw new Error(`Restore option ${flag} requires a value.`);
    }
    options[flag] = value;
  }

  const file = options['--file'];
  const target = options['--target'];
  const confirmation = options['--confirm'];
  if (!file || !target || !confirmation) {
    throw new Error('Restore requires --file <backup-file>, --target <database>, and --confirm "RESTORE <database>".');
  }
  if (confirmation !== `RESTORE ${target}`) {
    throw new Error(`Restore refused: pass --confirm "RESTORE ${target}" to confirm the destructive restore.`);
  }

  return { file, target };
}

function runTool(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: 'inherit' });
    child.once('error', (error) => {
      reject(new Error(`Unable to run ${command}; install PostgreSQL client tools and ensure they are on PATH. ${error.message}`));
    });
    child.once('close', (code, signal) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} failed${signal ? ` with signal ${signal}` : ` with exit code ${code}`}.`));
      }
    });
  });
}

async function runBackup() {
  const database = required(process.env, 'DB_NAME');
  const config = connectionConfig(process.env, database, 'Backup');
  const env = await toolEnvironment(config);
  const file = await reserveBackupPath(database);

  try {
    await runTool('pg_dump', pgDumpArgs(config, database, file), env);
    const details = await fs.stat(file);
    if (!details.isFile() || details.size === 0) {
      throw new Error('pg_dump did not produce a non-empty backup file.');
    }
  } catch (error) {
    await fs.rm(file, { force: true });
    throw error;
  }

  console.log(`Backup created: ${file}`);
}

async function runRestore(args) {
  const options = parseRestoreArgs(args);
  const config = connectionConfig(process.env, options.target, 'Restore');
  const file = path.resolve(process.cwd(), options.file);
  let details;
  try {
    details = await fs.stat(file);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error('Restore refused: --file must identify a non-empty backup file.');
    }
    throw error;
  }
  if (!details.isFile() || details.size === 0) {
    throw new Error('Restore refused: --file must identify a non-empty backup file.');
  }

  console.log(`Restoring ${file} into local development database ${options.target}.`);
  await runTool('pg_restore', pgRestoreArgs(config, options.target, file), await toolEnvironment(config));
  console.log(`Restore completed for ${options.target}.`);
}

async function main(args = process.argv.slice(2)) {
  const [command, ...options] = args;
  if (command === 'backup' && options.length === 0) {
    await runBackup();
    return;
  }
  if (command === 'restore') {
    await runRestore(options);
    return;
  }
  throw new Error('Usage: npm run db:backup | npm run db:restore -- --file <backup-file> --target <database> --confirm "RESTORE <database>"');
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Database backup/restore failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  assertLocalDevelopmentTarget,
  backupFilename,
  connectionConfig,
  parseRestoreArgs,
  pgDumpArgs,
  pgRestoreArgs,
};
