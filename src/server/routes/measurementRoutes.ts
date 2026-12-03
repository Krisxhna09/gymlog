import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { SessionManager } from '../middleware/security.ts';
import {
  heightEntrySchema,
  normalizeBodyWeightKg,
  normalizeHeightCm,
  parsePositiveIntId,
  weightEntrySchema,
} from '../lib/validation.ts';
import { evaluateUserReminders, type PushSender } from '../lib/reminders.ts';
import { listUserHeights, listUserNotifications, listUserWeights } from '../lib/dataService.ts';

interface WeightRow extends RowDataPacket {
  id: number;
  recorded_date: string;
  weight_kg: string | number;
  note: string;
  created_at: Date | string;
}

interface HeightRow extends RowDataPacket {
  id: number;
  recorded_date: string;
  height_cm: string | number;
  note: string;
  created_at: Date | string;
}

export function createMeasurementRoutes(
  db: DatabaseExecutor,
  sessionManager: SessionManager,
  pushSender: PushSender
): Router {
  const router = Router();
  router.use(sessionManager.requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const userId = req.authSession!.userId;
      const [weights, heights] = await Promise.all([
        listUserWeights(db, userId),
        listUserHeights(db, userId),
      ]);
      res.json({ weights, heights });
    } catch (err) {
      next(err);
    }
  });

  router.post('/weight', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = weightEntrySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid body weight entry.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.issues,
        });
        return;
      }

      const session = req.authSession!;
      const unit = parsed.data.inputUnit ?? session.unitSystem;
      const weightCheck = normalizeBodyWeightKg(parsed.data.weight, unit);
      if (!weightCheck.ok) {
        res.status(400).json({ error: weightCheck.message, code: 'VALIDATION_ERROR' });
        return;
      }

      const [insertRes] = await db.execute<ResultSetHeader>(
        `INSERT INTO weight_entries (user_id, recorded_date, weight_kg, note)
         VALUES (?, ?, ?, ?)`,
        [session.userId, parsed.data.recordedDate, weightCheck.weightKg, parsed.data.note]
      );

      const newId = Number(insertRes.insertId);
      const [rows] = await db.execute<WeightRow[]>(
        `SELECT id, recorded_date, weight_kg, note, created_at
         FROM weight_entries
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [newId, session.userId]
      );

      const reminderSettings = await evaluateUserReminders(db, session.userId, pushSender);
      const notifications = await listUserNotifications(db, session.userId);
      const row = rows[0]!;

      res.status(201).json({
        entry: {
          id: Number(row.id),
          recordedDate: String(row.recorded_date).slice(0, 10),
          weightKg: Number(row.weight_kg),
          note: row.note,
          createdAt:
            row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        },
        reminderSettings,
        notifications,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/weight/:id', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const entryId = parsePositiveIntId(req.params.id);
      if (!entryId) {
        res.status(400).json({ error: 'Invalid weight entry ID.', code: 'INVALID_ID' });
        return;
      }

      const session = req.authSession!;
      const [deleteRes] = await db.execute<ResultSetHeader>(
        'DELETE FROM weight_entries WHERE id = ? AND user_id = ?',
        [entryId, session.userId]
      );
      if (deleteRes.affectedRows === 0) {
        res.status(404).json({ error: 'Weight entry not found.', code: 'NOT_FOUND' });
        return;
      }

      const reminderSettings = await evaluateUserReminders(db, session.userId, pushSender);
      res.json({ ok: true, deletedId: entryId, reminderSettings });
    } catch (err) {
      next(err);
    }
  });

  router.post('/height', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = heightEntrySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid height entry.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.issues,
        });
        return;
      }

      const session = req.authSession!;
      const heightCheck = normalizeHeightCm(parsed.data, session.unitSystem);
      if (!heightCheck.ok) {
        res.status(400).json({ error: heightCheck.message, code: 'VALIDATION_ERROR' });
        return;
      }

      const [insertRes] = await db.execute<ResultSetHeader>(
        `INSERT INTO height_entries (user_id, recorded_date, height_cm, note)
         VALUES (?, ?, ?, ?)`,
        [session.userId, parsed.data.recordedDate, heightCheck.heightCm, parsed.data.note]
      );

      const newId = Number(insertRes.insertId);
      const [rows] = await db.execute<HeightRow[]>(
        `SELECT id, recorded_date, height_cm, note, created_at
         FROM height_entries
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [newId, session.userId]
      );

      const reminderSettings = await evaluateUserReminders(db, session.userId, pushSender);
      const notifications = await listUserNotifications(db, session.userId);
      const row = rows[0]!;

      res.status(201).json({
        entry: {
          id: Number(row.id),
          recordedDate: String(row.recorded_date).slice(0, 10),
          heightCm: Number(row.height_cm),
          note: row.note,
          createdAt:
            row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        },
        reminderSettings,
        notifications,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/height/:id', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const entryId = parsePositiveIntId(req.params.id);
      if (!entryId) {
        res.status(400).json({ error: 'Invalid height entry ID.', code: 'INVALID_ID' });
        return;
      }

      const session = req.authSession!;
      const [deleteRes] = await db.execute<ResultSetHeader>(
        'DELETE FROM height_entries WHERE id = ? AND user_id = ?',
        [entryId, session.userId]
      );
      if (deleteRes.affectedRows === 0) {
        res.status(404).json({ error: 'Height entry not found.', code: 'NOT_FOUND' });
        return;
      }

      const reminderSettings = await evaluateUserReminders(db, session.userId, pushSender);
      res.json({ ok: true, deletedId: entryId, reminderSettings });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
