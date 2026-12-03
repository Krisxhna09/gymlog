import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { AppConfig } from '../config.ts';
import type { CidrRange } from '../lib/clientIp.ts';
import { isRequestSecure } from '../lib/clientIp.ts';
import type { UnitSystem } from '../../shared/types.ts';

export const SESSION_COOKIE_NAME = 'gymlog_sid';
export const PRE_CSRF_COOKIE_NAME = 'gymlog_pre_csrf';

export interface AuthenticatedSession {
  sessionIdHash: string;
  userId: number;
  userHandle: string;
  unitSystem: UnitSystem;
  userCreatedAt: string;
  csrfToken: string;
}

interface SessionQueryRow extends RowDataPacket {
  session_id_hash: string;
  user_pk: number;
  user_id: string;
  unit_system: UnitSystem;
  user_created_at: Date | string;
  csrf_token: string;
  expires_at: Date | string;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateRandomTokenHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function resolveCookieSecure(req: Request, config: AppConfig, trustedRanges: CidrRange[]): boolean {
  if (config.cookieSecure === true) return true;
  if (config.cookieSecure === false) return false;
  return isRequestSecure(req, trustedRanges);
}

export function formatSetCookie(
  name: string,
  value: string,
  options: {
    httpOnly: boolean;
    secure: boolean;
    sameSite: 'Lax' | 'Strict';
    maxAgeSeconds?: number;
    path?: string;
  }
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path ?? '/'}`, `SameSite=${options.sameSite}`];
  if (options.httpOnly) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  if (options.maxAgeSeconds !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieStr: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

export interface SessionManager {
  attachSession: (req: Request, res: Response, next: NextFunction) => Promise<void>;
  requireAuth: (req: Request, res: Response, next: NextFunction) => void;
  requireCsrf: (req: Request, res: Response, next: NextFunction) => void;
  getOrCreatePreCsrfToken: (req: Request, res: Response) => string;
  createSession: (
    req: Request,
    res: Response,
    userId: number,
    userHandle: string,
    unitSystem: UnitSystem,
    userCreatedAt: string
  ) => Promise<AuthenticatedSession>;
  destroySession: (req: Request, res: Response) => Promise<void>;
  destroyOtherSessions: (userId: number, keepSessionIdHash: string) => Promise<void>;
}

export function createSessionManager(
  db: DatabaseExecutor,
  config: AppConfig,
  trustedRanges: CidrRange[],
  preCsrfSecret: string = generateRandomTokenHex(32)
): SessionManager {
  const sessionTtlMs = config.sessionTtlHours * 3600 * 1000;
  const sessionTtlSeconds = config.sessionTtlHours * 3600;

  function derivePreCsrfToken(cookieSecret: string): string {
    return crypto.createHmac('sha256', preCsrfSecret).update(cookieSecret).digest('hex');
  }

  function getOrCreatePreCsrfToken(req: Request, res: Response): string {
    const cookies = parseCookies(req.headers.cookie);
    const existing = cookies[PRE_CSRF_COOKIE_NAME];
    if (existing && /^[0-9a-f]{64}$/.test(existing)) {
      return derivePreCsrfToken(existing);
    }
    const freshCookieSecret = generateRandomTokenHex(32);
    const secure = resolveCookieSecure(req, config, trustedRanges);
    appendSetCookie(
      res,
      formatSetCookie(PRE_CSRF_COOKIE_NAME, freshCookieSecret, {
        httpOnly: true,
        secure,
        sameSite: 'Lax',
        maxAgeSeconds: 24 * 3600,
      })
    );
    return derivePreCsrfToken(freshCookieSecret);
  }

  async function createSession(
    req: Request,
    res: Response,
    userId: number,
    userHandle: string,
    unitSystem: UnitSystem,
    userCreatedAt: string
  ): Promise<AuthenticatedSession> {
    // Always rotate/replace any existing session token to prevent session fixation.
    if (req.authSession?.sessionIdHash) {
      await db.execute('DELETE FROM sessions WHERE id = ?', [req.authSession.sessionIdHash]);
    }

    const rawToken = generateRandomTokenHex(32);
    const sessionIdHash = sha256Hex(rawToken);
    const csrfToken = generateRandomTokenHex(32);
    const expiresAt = new Date(Date.now() + sessionTtlMs);
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 255);
    const ip = req.clientIp || '0.0.0.0';

    await db.execute(
      `INSERT INTO sessions (id, user_id, csrf_token, created_ip, user_agent, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [sessionIdHash, userId, csrfToken, ip, ua, expiresAt]
    );

    const secure = resolveCookieSecure(req, config, trustedRanges);
    appendSetCookie(
      res,
      formatSetCookie(SESSION_COOKIE_NAME, rawToken, {
        httpOnly: true,
        secure,
        sameSite: 'Lax',
        maxAgeSeconds: sessionTtlSeconds,
      })
    );

    const session: AuthenticatedSession = {
      sessionIdHash,
      userId,
      userHandle,
      unitSystem,
      userCreatedAt,
      csrfToken,
    };
    req.authSession = session;
    return session;
  }

  async function destroySession(req: Request, res: Response): Promise<void> {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      const hash = sha256Hex(rawToken);
      await db.execute('DELETE FROM sessions WHERE id = ?', [hash]);
    } else if (req.authSession?.sessionIdHash) {
      await db.execute('DELETE FROM sessions WHERE id = ?', [req.authSession.sessionIdHash]);
    }

    const secure = resolveCookieSecure(req, config, trustedRanges);
    appendSetCookie(
      res,
      formatSetCookie(SESSION_COOKIE_NAME, '', {
        httpOnly: true,
        secure,
        sameSite: 'Lax',
        maxAgeSeconds: 0,
      })
    );
    req.authSession = null;
  }

  async function destroyOtherSessions(userId: number, keepSessionIdHash: string): Promise<void> {
    await db.execute('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [
      userId,
      keepSessionIdHash,
    ]);
  }

  const attachSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    req.authSession = null;
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken || !/^[0-9a-f]{64}$/.test(rawToken)) {
      next();
      return;
    }

    const sessionIdHash = sha256Hex(rawToken);
    try {
      const [rows] = await db.execute<SessionQueryRow[]>(
        `SELECT s.id AS session_id_hash,
                u.id AS user_pk,
                u.user_id,
                u.unit_system,
                u.created_at AS user_created_at,
                s.csrf_token,
                s.expires_at
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.id = ?
         LIMIT 1`,
        [sessionIdHash]
      );

      const row = rows[0];
      if (!row) {
        next();
        return;
      }

      const expiresAtMs =
        row.expires_at instanceof Date ? row.expires_at.getTime() : Date.parse(String(row.expires_at));
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
        await db.execute('DELETE FROM sessions WHERE id = ?', [sessionIdHash]);
        const secure = resolveCookieSecure(req, config, trustedRanges);
        appendSetCookie(
          res,
          formatSetCookie(SESSION_COOKIE_NAME, '', {
            httpOnly: true,
            secure,
            sameSite: 'Lax',
            maxAgeSeconds: 0,
          })
        );
        next();
        return;
      }

      const createdStr =
        row.user_created_at instanceof Date
          ? row.user_created_at.toISOString()
          : String(row.user_created_at);

      req.authSession = {
        sessionIdHash: row.session_id_hash,
        userId: Number(row.user_pk),
        userHandle: row.user_id,
        unitSystem: row.unit_system,
        userCreatedAt: createdStr,
        csrfToken: row.csrf_token,
      };

      // Sliding session activity update (at most once every 5 minutes in practice, lightweight here)
      await db.execute('UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP(3) WHERE id = ?', [
        sessionIdHash,
      ]);
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authSession) {
      res.status(401).json({
        error: 'Authentication required.',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    next();
  };

  const requireCsrf = (req: Request, res: Response, next: NextFunction): void => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    // Defense-in-depth origin/fetch-site check against cross-site requests
    const secFetchSite = req.headers['sec-fetch-site'];
    if (typeof secFetchSite === 'string' && secFetchSite.toLowerCase() === 'cross-site') {
      res.status(403).json({ error: 'Cross-site state mutation blocked.', code: 'CSRF_FORBIDDEN' });
      return;
    }

    const originHeader = req.headers.origin;
    const hostHeader = req.headers.host;
    if (typeof originHeader === 'string' && hostHeader) {
      try {
        const originUrl = new URL(originHeader);
        const expectedProto = isRequestSecure(req, trustedRanges) ? 'https:' : 'http:';
        if (originUrl.host !== hostHeader || originUrl.protocol !== expectedProto) {
          res.status(403).json({ error: 'Origin mismatch blocked.', code: 'CSRF_FORBIDDEN' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid Origin header.', code: 'CSRF_FORBIDDEN' });
        return;
      }
    }

    const headerTokenRaw = req.headers['x-csrf-token'];
    const headerToken = typeof headerTokenRaw === 'string' ? headerTokenRaw.trim() : '';

    if (req.authSession) {
      if (!safeEqualHex(headerToken, req.authSession.csrfToken)) {
        res.status(403).json({ error: 'Invalid or missing CSRF token.', code: 'CSRF_INVALID' });
        return;
      }
      next();
      return;
    }

    // Pre-authentication endpoints (login / register): validate HMAC against HttpOnly pre-CSRF cookie
    const cookies = parseCookies(req.headers.cookie);
    const cookieSecret = cookies[PRE_CSRF_COOKIE_NAME] ?? '';
    if (!/^[0-9a-f]{64}$/.test(cookieSecret)) {
      res.status(403).json({ error: 'Missing CSRF session cookie.', code: 'CSRF_INVALID' });
      return;
    }
    const expected = derivePreCsrfToken(cookieSecret);
    if (!safeEqualHex(headerToken, expected)) {
      res.status(403).json({ error: 'Invalid or missing CSRF token.', code: 'CSRF_INVALID' });
      return;
    }
    next();
  };

  return {
    attachSession,
    requireAuth,
    requireCsrf,
    getOrCreatePreCsrfToken,
    createSession,
    destroySession,
    destroyOtherSessions,
  };
}
