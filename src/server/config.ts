import fs from 'node:fs';
import path from 'node:path';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  host: string;
  mysql: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    connectionLimit: number;
    ssl: boolean;
    caCert?: string | null;
  };
  cookieSecure: 'auto' | boolean;
  sessionTtlHours: number;
  trustedProxies: string[];
  rateLimitMax: number;
  rateLimitWindowMs: number;
  maxCompressedBodyBytes: number;
  maxDecompressedBodyBytes: number;
  vapidSubject: string;
  vapidPublicKey: string;
  vapidPrivateKey: string;
  reminderCheckIntervalMs: number;
}

/**
 * Loads .env variables if present without overwriting existing environment variables.
 */
export function loadDotEnv(cwd: string = process.cwd()): void {
  const envPath = path.join(cwd, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function parseIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid integer environment variable ${name}=${raw} (expected ${min}..${max})`);
  }
  return parsed;
}

function parseCookieSecure(raw: string | undefined): 'auto' | boolean {
  if (!raw || raw === 'auto') return 'auto';
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new Error(`Invalid COOKIE_SECURE value: ${raw}`);
}

function resolveCaCert(env: NodeJS.ProcessEnv): string | null {
  const inline = env.MYSQL_CA_CERT?.trim();
  if (inline) {
    return inline.replace(/\\n/g, '\n');
  }
  const certPath = env.MYSQL_CA_CERT_PATH?.trim();
  if (certPath) {
    return fs.readFileSync(certPath, 'utf8');
  }
  return null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const trustedRaw = env.TRUSTED_PROXIES ?? '';
  const trustedProxies = trustedRaw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const caCert = resolveCaCert(env);

  return {
    nodeEnv: env.NODE_ENV || 'development',
    port: parseIntEnv('PORT', 3000, 1, 65535),
    host: env.HOST || '127.0.0.1',
    mysql: {
      host: env.MYSQL_HOST || '127.0.0.1',
      port: parseIntEnv('MYSQL_PORT', 3306, 1, 65535),
      user: env.MYSQL_USER || 'gymlog_app',
      password: env.MYSQL_PASSWORD || '',
      database: env.MYSQL_DATABASE || 'gymlog',
      connectionLimit: parseIntEnv('MYSQL_CONNECTION_LIMIT', 10, 1, 100),
      ssl: env.MYSQL_SSL === 'true' || Boolean(caCert),
      caCert,
    },
    cookieSecure: parseCookieSecure(env.COOKIE_SECURE),
    sessionTtlHours: parseIntEnv('SESSION_TTL_HOURS', 168, 1, 720),
    trustedProxies,
    rateLimitMax: parseIntEnv('RATE_LIMIT_MAX', 10, 1, 10000),
    rateLimitWindowMs: parseIntEnv('RATE_LIMIT_WINDOW_MS', 60_000, 1000, 3_600_000),
    maxCompressedBodyBytes: parseIntEnv('MAX_COMPRESSED_BODY_BYTES', 32 * 1024, 256, 1024 * 1024),
    maxDecompressedBodyBytes: parseIntEnv('MAX_DECOMPRESSED_BODY_BYTES', 128 * 1024, 512, 5 * 1024 * 1024),
    vapidSubject: env.VAPID_SUBJECT || 'mailto:admin@gymlog.example.com',
    vapidPublicKey: env.VAPID_PUBLIC_KEY || '',
    vapidPrivateKey: env.VAPID_PRIVATE_KEY || '',
    reminderCheckIntervalMs: parseIntEnv('REMINDER_CHECK_INTERVAL_MS', 60_000, 5000, 3_600_000),
  };
}
