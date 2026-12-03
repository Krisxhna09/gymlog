import { Router } from 'express';
import type { RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { SessionManager } from '../middleware/security.ts';
import { changePasswordSchema, updateUnitsSchema } from '../lib/validation.ts';
import { hashPassword, verifyPassword } from '../lib/password.ts';

interface PasswordRow extends RowDataPacket {
  password_hash: string;
}

export function createAccountRoutes(
  db: DatabaseExecutor,
  sessionManager: SessionManager
): Router {
  const router = Router();
  router.use(sessionManager.requireAuth);

  router.put('/units', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = updateUnitsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid unit system.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const session = req.authSession!;
      await db.execute('UPDATE users SET unit_system = ? WHERE id = ?', [
        parsed.data.unitSystem,
        session.userId,
      ]);

      session.unitSystem = parsed.data.unitSystem;
      res.json({
        user: {
          id: session.userId,
          userId: session.userHandle,
          unitSystem: parsed.data.unitSystem,
          createdAt: session.userCreatedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/password', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid password change request.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.issues,
        });
        return;
      }

      const session = req.authSession!;
      const [rows] = await db.execute<PasswordRow[]>(
        'SELECT password_hash FROM users WHERE id = ? LIMIT 1',
        [session.userId]
      );
      const userRow = rows[0];
      if (!userRow) {
        res.status(404).json({ error: 'Account not found.', code: 'NOT_FOUND' });
        return;
      }

      const valid = await verifyPassword(userRow.password_hash, parsed.data.currentPassword);
      if (!valid) {
        res.status(401).json({
          error: 'Current password is incorrect.',
          code: 'INVALID_CURRENT_PASSWORD',
        });
        return;
      }

      const newHash = await hashPassword(parsed.data.newPassword);
      await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
        newHash,
        session.userId,
      ]);

      // Rotate current session and revoke all other sessions
      const freshSession = await sessionManager.createSession(
        req,
        res,
        session.userId,
        session.userHandle,
        session.unitSystem,
        session.userCreatedAt
      );
      await sessionManager.destroyOtherSessions(session.userId, freshSession.sessionIdHash);

      res.json({ ok: true, csrfToken: freshSession.csrfToken });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sessions/revoke-others', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const session = req.authSession!;
      await sessionManager.destroyOtherSessions(session.userId, session.sessionIdHash);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
