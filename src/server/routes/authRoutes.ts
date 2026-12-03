import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { SessionManager } from '../middleware/security.ts';
import type { UnitSystem } from '../../shared/types.ts';
import { hashPassword, needsPasswordRehash, verifyPassword } from '../lib/password.ts';
import { loginSchema, registerSchema } from '../lib/validation.ts';
import { buildAuthenticatedBootstrap } from '../lib/dataService.ts';
import type { PushSender } from '../lib/reminders.ts';

interface UserRow extends RowDataPacket {
  id: number;
  user_id: string;
  user_id_canonical: string;
  password_hash: string;
  unit_system: UnitSystem;
  created_at: Date | string;
}

// Precomputed valid Argon2id hash for constant-time dummy verification when user_id is missing.
const DUMMY_ARGON2ID_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$Y3J5cHRvRHVtbXlTYWx0MTI$T2z4m2U2vE8L4q4j6t5i0Q6q7V2j8N1x9Z0m4y3s2kA';

export function createAuthRoutes(
  db: DatabaseExecutor,
  sessionManager: SessionManager,
  pushSender: PushSender
): Router {
  const router = Router();

  router.get('/bootstrap', async (req, res, next) => {
    try {
      if (!req.authSession) {
        const csrfToken = sessionManager.getOrCreatePreCsrfToken(req, res);
        res.json({
          authenticated: false,
          csrfToken,
          pushConfigured: pushSender.configured,
          vapidPublicKey: pushSender.publicKey,
          user: null,
          workouts: [],
          weights: [],
          heights: [],
          reminderSettings: null,
          notifications: [],
          pushSubscriptionCount: 0,
        });
        return;
      }

      const payload = await buildAuthenticatedBootstrap(db, req.authSession, pushSender);
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.get('/auth/csrf', (req, res) => {
    if (req.authSession) {
      res.json({ csrfToken: req.authSession.csrfToken });
      return;
    }
    const csrfToken = sessionManager.getOrCreatePreCsrfToken(req, res);
    res.json({ csrfToken });
  });

  router.post('/auth/register', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid registration data.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.issues,
        });
        return;
      }

      const { userId, password, unitSystem, timezone } = parsed.data;
      const canonical = userId.toLowerCase();

      const passwordHash = await hashPassword(password);
      const conn = await db.getConnection();
      let newUserPk: number;

      try {
        await conn.beginTransaction();
        const [insertResult] = await conn.execute<ResultSetHeader>(
          `INSERT INTO users (user_id, user_id_canonical, password_hash, unit_system)
           VALUES (?, ?, ?, ?)`,
          [userId, canonical, passwordHash, unitSystem]
        );
        newUserPk = Number(insertResult.insertId);

        await conn.execute(
          `INSERT INTO reminder_settings (user_id, enabled, reminder_time, timezone)
           VALUES (?, TRUE, '09:00', ?)`,
          [newUserPk, timezone ?? 'UTC']
        );

        await conn.commit();
      } catch (dbErr: unknown) {
        await conn.rollback();
        const errCode =
          typeof dbErr === 'object' && dbErr !== null && 'code' in dbErr
            ? String((dbErr as { code?: unknown }).code)
            : '';
        if (errCode === 'ER_DUP_ENTRY') {
          res.status(409).json({
            error: 'That user ID is already registered.',
            code: 'USER_ID_TAKEN',
          });
          return;
        }
        throw dbErr;
      } finally {
        conn.release();
      }

      const createdAt = new Date().toISOString();
      const session = await sessionManager.createSession(
        req,
        res,
        newUserPk,
        userId,
        unitSystem,
        createdAt
      );
      const payload = await buildAuthenticatedBootstrap(db, session, pushSender);
      res.status(201).json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid login credentials.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const { userId, password } = parsed.data;
      const canonical = userId.toLowerCase();

      const [rows] = await db.execute<UserRow[]>(
        `SELECT id, user_id, user_id_canonical, password_hash, unit_system, created_at
         FROM users
         WHERE user_id_canonical = ?
         LIMIT 1`,
        [canonical]
      );

      const userRow = rows[0];
      if (!userRow) {
        // Perform constant-time work against a valid Argon2id hash to mitigate user enumeration.
        await verifyPassword(DUMMY_ARGON2ID_HASH, password);
        res.status(401).json({
          error: 'Invalid user ID or password.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      const passwordValid = await verifyPassword(userRow.password_hash, password);
      if (!passwordValid) {
        res.status(401).json({
          error: 'Invalid user ID or password.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      if (needsPasswordRehash(userRow.password_hash)) {
        const upgradedHash = await hashPassword(password);
        await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
          upgradedHash,
          Number(userRow.id),
        ]);
      }

      const createdAt =
        userRow.created_at instanceof Date
          ? userRow.created_at.toISOString()
          : String(userRow.created_at);

      const session = await sessionManager.createSession(
        req,
        res,
        Number(userRow.id),
        userRow.user_id,
        userRow.unit_system,
        createdAt
      );
      const payload = await buildAuthenticatedBootstrap(db, session, pushSender);
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      await sessionManager.destroySession(req, res);
      const csrfToken = sessionManager.getOrCreatePreCsrfToken(req, res);
      res.json({ ok: true, csrfToken });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
