import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { SessionManager } from '../middleware/security.ts';
import {
  parsePositiveIntId,
  pushSubscriptionSchema,
  pushUnsubscribeSchema,
  reminderSettingsSchema,
  snoozeSchema,
} from '../lib/validation.ts';
import {
  evaluateUserReminders,
  getLocalDateAndTime,
  getReminderSettingsForUser,
  hashPushEndpoint,
  type PushSender,
} from '../lib/reminders.ts';
import { listUserNotifications } from '../lib/dataService.ts';

interface CountRow extends RowDataPacket {
  cnt: number;
}

export function createReminderRoutes(
  db: DatabaseExecutor,
  sessionManager: SessionManager,
  pushSender: PushSender
): Router {
  const router = Router();
  router.use(sessionManager.requireAuth);

  router.put('/reminders/settings', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = reminderSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid reminder settings.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const userId = req.authSession!.userId;
      const { enabled, reminderTime, timezone } = parsed.data;

      await db.execute(
        `INSERT INTO reminder_settings (user_id, enabled, reminder_time, timezone)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           enabled = VALUES(enabled),
           reminder_time = VALUES(reminder_time),
           timezone = VALUES(timezone)`,
        [userId, enabled, reminderTime, timezone]
      );

      // If re-enabling, clear active snooze so user controls take immediate effect.
      if (enabled) {
        await db.execute(
          `UPDATE reminder_settings
           SET snoozed_until = NULL, height_snoozed_until = NULL
           WHERE user_id = ?`,
          [userId]
        );
      }

      const reminderSettings = await evaluateUserReminders(db, userId, pushSender);
      const notifications = await listUserNotifications(db, userId);

      res.json({ reminderSettings, notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reminders/snooze', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = snoozeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid snooze request.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const userId = req.authSession!.userId;
      const { action, minutes, untilTomorrow, target } = parsed.data;

      if (action === 'resume') {
        if (target === 'all') {
          await db.execute(
            `UPDATE reminder_settings
             SET snoozed_until = NULL, height_snoozed_until = NULL
             WHERE user_id = ?`,
            [userId]
          );
        } else if (target === 'weight') {
          await db.execute(
            'UPDATE reminder_settings SET snoozed_until = NULL WHERE user_id = ?',
            [userId]
          );
        } else {
          await db.execute(
            'UPDATE reminder_settings SET height_snoozed_until = NULL WHERE user_id = ?',
            [userId]
          );
        }
      } else {
        const currentSettings = await getReminderSettingsForUser(db, userId);
        let snoozeMs: number;
        if (untilTomorrow) {
          // Snooze ~18 hours or at least past today in user's local timezone
          const now = new Date();
          const { dateStr: todayLocal } = getLocalDateAndTime(now, currentSettings.timezone);
          // Compute until next calendar day occurs in user's timezone (up to 24h)
          let probe = new Date(now.getTime() + 60 * 60 * 1000);
          while (getLocalDateAndTime(probe, currentSettings.timezone).dateStr === todayLocal) {
            probe = new Date(probe.getTime() + 60 * 60 * 1000);
          }
          snoozeMs = probe.getTime() - now.getTime();
        } else {
          snoozeMs = (minutes ?? 60) * 60 * 1000;
        }

        const snoozeUntil = new Date(Date.now() + snoozeMs);

        if (target === 'height') {
          await db.execute(
            `UPDATE reminder_settings
             SET height_snoozed_until = ?, last_height_notified_date = NULL
             WHERE user_id = ?`,
            [snoozeUntil, userId]
          );
          await db.execute(
            `UPDATE notifications
             SET is_read = TRUE
             WHERE user_id = ? AND type = 'height_monthly_prompt' AND dismissed_at IS NULL`,
            [userId]
          );
        } else if (target === 'weight') {
          await db.execute(
            `UPDATE reminder_settings
             SET snoozed_until = ?, last_weight_notified_date = NULL
             WHERE user_id = ?`,
            [snoozeUntil, userId]
          );
          await db.execute(
            `UPDATE notifications
             SET is_read = TRUE
             WHERE user_id = ? AND type = 'weight_reminder' AND dismissed_at IS NULL`,
            [userId]
          );
        } else {
          await db.execute(
            `UPDATE reminder_settings
             SET snoozed_until = ?, height_snoozed_until = ?,
                 last_weight_notified_date = NULL, last_height_notified_date = NULL
             WHERE user_id = ?`,
            [snoozeUntil, snoozeUntil, userId]
          );
          await db.execute(
            `UPDATE notifications
             SET is_read = TRUE
             WHERE user_id = ? AND dismissed_at IS NULL`,
            [userId]
          );
        }
      }

      const reminderSettings = await evaluateUserReminders(db, userId, pushSender);
      const notifications = await listUserNotifications(db, userId);

      res.json({ reminderSettings, notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/sync', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const userId = req.authSession!.userId;
      const reminderSettings = await evaluateUserReminders(db, userId, pushSender);
      const notifications = await listUserNotifications(db, userId);
      res.json({ reminderSettings, notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/read-all', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const userId = req.authSession!.userId;
      await db.execute(
        'UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND dismissed_at IS NULL',
        [userId]
      );
      const notifications = await listUserNotifications(db, userId);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/:id/read', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const notifId = parsePositiveIntId(req.params.id);
      if (!notifId) {
        res.status(400).json({ error: 'Invalid notification ID.', code: 'INVALID_ID' });
        return;
      }

      const [updateRes] = await db.execute<ResultSetHeader>(
        'UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?',
        [notifId, req.authSession!.userId]
      );
      if (updateRes.affectedRows === 0) {
        res.status(404).json({ error: 'Notification not found.', code: 'NOT_FOUND' });
        return;
      }

      const notifications = await listUserNotifications(db, req.authSession!.userId);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/:id/dismiss', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const notifId = parsePositiveIntId(req.params.id);
      if (!notifId) {
        res.status(400).json({ error: 'Invalid notification ID.', code: 'INVALID_ID' });
        return;
      }

      const [updateRes] = await db.execute<ResultSetHeader>(
        `UPDATE notifications
         SET is_read = TRUE, dismissed_at = CURRENT_TIMESTAMP(3)
         WHERE id = ? AND user_id = ?`,
        [notifId, req.authSession!.userId]
      );
      if (updateRes.affectedRows === 0) {
        res.status(404).json({ error: 'Notification not found.', code: 'NOT_FOUND' });
        return;
      }

      const notifications = await listUserNotifications(db, req.authSession!.userId);
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  });

  router.post('/push/subscribe', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = pushSubscriptionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid push subscription payload.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const userId = req.authSession!.userId;
      const endpointHash = hashPushEndpoint(parsed.data.endpoint);
      const ua = String(req.headers['user-agent'] ?? '').slice(0, 255);

      await db.execute(
        `INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash, p256dh, auth, user_agent)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           p256dh = VALUES(p256dh),
           auth = VALUES(auth),
           user_agent = VALUES(user_agent)`,
        [
          userId,
          parsed.data.endpoint,
          endpointHash,
          parsed.data.keys.p256dh,
          parsed.data.keys.auth,
          ua,
        ]
      );

      const [countRows] = await db.execute<CountRow[]>(
        'SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?',
        [userId]
      );

      res.status(201).json({
        ok: true,
        pushSubscriptionCount: Number(countRows[0]?.cnt ?? 0),
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/push/subscribe', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = pushUnsubscribeSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid unsubscribe payload.', code: 'VALIDATION_ERROR' });
        return;
      }

      const userId = req.authSession!.userId;
      if (parsed.data.endpoint) {
        await db.execute(
          'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?',
          [userId, hashPushEndpoint(parsed.data.endpoint)]
        );
      } else {
        await db.execute('DELETE FROM push_subscriptions WHERE user_id = ?', [userId]);
      }

      const [countRows] = await db.execute<CountRow[]>(
        'SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?',
        [userId]
      );

      res.json({
        ok: true,
        pushSubscriptionCount: Number(countRows[0]?.cnt ?? 0),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/push/test', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      if (!pushSender.configured) {
        res.status(503).json({
          error:
            'Push notifications are not configured on this server (missing VAPID keys).',
          code: 'PUSH_NOT_CONFIGURED',
        });
        return;
      }

      const userId = req.authSession!.userId;
      const sent = await pushSender.sendToUser(userId, {
        title: 'Gymlog Push Active',
        body: 'Push notifications are configured and working on this device.',
        actionPath: '/reminders',
        tag: 'gymlog-push-test',
      });

      res.json({ ok: true, sentCount: sent });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
