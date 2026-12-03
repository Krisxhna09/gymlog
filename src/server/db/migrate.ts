import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';
import { loadConfig, loadDotEnv } from '../config.ts';
import { buildMysqlSslOptions } from './pool.ts';

interface MigrationRow extends RowDataPacket {
  version: string;
  checksum: string;
}

/**
 * Splits a SQL migration script into single statements safely outside comments and strings.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!;
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
    }

    if (ch === "'" && !inDouble && sql[i - 1] !== '\\') {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && sql[i - 1] !== '\\') {
      inDouble = !inDouble;
    }

    if (ch === ';' && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export async function runMigrations(): Promise<void> {
  loadDotEnv();
  const cfg = loadConfig();

  const dbIdent = cfg.mysql.database.replace(/[^a-zA-Z0-9_]/g, '');
  if (!dbIdent || dbIdent !== cfg.mysql.database) {
    throw new Error(`Unsafe MYSQL_DATABASE name: ${cfg.mysql.database}`);
  }

  const ssl = buildMysqlSslOptions(cfg.mysql);
  const baseConnOpts = {
    host: cfg.mysql.host,
    port: cfg.mysql.port,
    user: cfg.mysql.user,
    password: cfg.mysql.password,
    timezone: 'Z',
    ...(ssl ? { ssl } : {}),
  };

  let conn: mysql.Connection;
  try {
    // Prefer connecting directly to MYSQL_DATABASE (works on managed MySQL like Aiven defaultdb).
    conn = await mysql.createConnection({
      ...baseConnOpts,
      database: cfg.mysql.database,
    });
  } catch (err: unknown) {
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const errNo =
      typeof err === 'object' && err !== null && 'errno' in err
        ? Number((err as { errno?: unknown }).errno)
        : 0;
    if (errCode !== 'ER_BAD_DB_ERROR' && errNo !== 1049) {
      throw err;
    }

    const bootstrapConn = await mysql.createConnection(baseConnOpts);
    try {
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbIdent}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await bootstrapConn.end();
    }

    conn = await mysql.createConnection({
      ...baseConnOpts,
      database: cfg.mysql.database,
    });
  }

  try {
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(64) NOT NULL,
        checksum CHAR(64) NOT NULL,
        applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const __filename = fileURLToPath(import.meta.url);
    const projectRoot = path.resolve(path.dirname(__filename), '../../..');
    const migrationsDir = path.join(projectRoot, 'db', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const [appliedRows] = await conn.execute<MigrationRow[]>(
      'SELECT version, checksum FROM schema_migrations'
    );
    const appliedMap = new Map(appliedRows.map((r) => [r.version, r.checksum]));

    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const rawSql = fs.readFileSync(fullPath, 'utf8');
      const checksum = crypto.createHash('sha256').update(rawSql).digest('hex');

      const existingChecksum = appliedMap.get(file);
      if (existingChecksum) {
        if (existingChecksum !== checksum) {
          throw new Error(
            `Checksum mismatch for already-applied migration ${file}. Refuse to continue.`
          );
        }
        console.log(`[migrate] Skipping already applied: ${file}`);
        continue;
      }

      console.log(`[migrate] Applying ${file}...`);
      const statements = splitSqlStatements(rawSql);
      for (const stmt of statements) {
        await conn.query(stmt);
      }

      await conn.execute(
        'INSERT INTO schema_migrations (version, checksum) VALUES (?, ?)',
        [file, checksum]
      );
      console.log(`[migrate] Applied ${file}`);
    }

    console.log('[migrate] All migrations are up to date.');
  } finally {
    await conn.end();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  runMigrations().catch((err) => {
    console.error('[migrate] Migration failed:', err);
    process.exit(1);
  });
}
