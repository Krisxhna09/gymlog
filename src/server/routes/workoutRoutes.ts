import { Router } from 'express';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { SessionManager } from '../middleware/security.ts';
import {
  normalizeWorkoutWeightKg,
  parsePositiveIntId,
  workoutInputSchema,
} from '../lib/validation.ts';
import { listUserWorkouts } from '../lib/dataService.ts';

interface WorkoutRow extends RowDataPacket {
  id: number;
  workout_date: string;
  exercise: string;
  sets: number;
  reps: number;
  weight_kg: string | number;
  notes: string;
  created_at: Date | string;
  updated_at: Date | string;
}

export function createWorkoutRoutes(
  db: DatabaseExecutor,
  sessionManager: SessionManager
): Router {
  const router = Router();

  router.use(sessionManager.requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const workouts = await listUserWorkouts(db, req.authSession!.userId);
      res.json({ workouts });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const parsed = workoutInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid workout entry.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.issues,
        });
        return;
      }

      const session = req.authSession!;
      const unit = parsed.data.inputUnit ?? session.unitSystem;
      const weightCheck = normalizeWorkoutWeightKg(parsed.data.weight, unit);
      if (!weightCheck.ok) {
        res.status(400).json({ error: weightCheck.message, code: 'VALIDATION_ERROR' });
        return;
      }

      const [insertRes] = await db.execute<ResultSetHeader>(
        `INSERT INTO workouts (user_id, workout_date, exercise, sets, reps, weight_kg, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          session.userId,
          parsed.data.workoutDate,
          parsed.data.exercise,
          parsed.data.sets,
          parsed.data.reps,
          weightCheck.weightKg,
          parsed.data.notes,
        ]
      );

      const newId = Number(insertRes.insertId);
      const [rows] = await db.execute<WorkoutRow[]>(
        `SELECT id, workout_date, exercise, sets, reps, weight_kg, notes, created_at, updated_at
         FROM workouts
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [newId, session.userId]
      );

      const row = rows[0]!;
      res.status(201).json({
        workout: {
          id: Number(row.id),
          workoutDate: String(row.workout_date).slice(0, 10),
          exercise: row.exercise,
          sets: Number(row.sets),
          reps: Number(row.reps),
          weightKg: Number(row.weight_kg),
          notes: row.notes,
          createdAt:
            row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
          updatedAt:
            row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const workoutId = parsePositiveIntId(req.params.id);
      if (!workoutId) {
        res.status(400).json({ error: 'Invalid workout ID.', code: 'INVALID_ID' });
        return;
      }

      const parsed = workoutInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid workout entry.',
          code: 'VALIDATION_ERROR',
          details: parsed.error.issues,
        });
        return;
      }

      const session = req.authSession!;
      const unit = parsed.data.inputUnit ?? session.unitSystem;
      const weightCheck = normalizeWorkoutWeightKg(parsed.data.weight, unit);
      if (!weightCheck.ok) {
        res.status(400).json({ error: weightCheck.message, code: 'VALIDATION_ERROR' });
        return;
      }

      const [updateRes] = await db.execute<ResultSetHeader>(
        `UPDATE workouts
         SET workout_date = ?, exercise = ?, sets = ?, reps = ?, weight_kg = ?, notes = ?
         WHERE id = ? AND user_id = ?`,
        [
          parsed.data.workoutDate,
          parsed.data.exercise,
          parsed.data.sets,
          parsed.data.reps,
          weightCheck.weightKg,
          parsed.data.notes,
          workoutId,
          session.userId,
        ]
      );

      if (updateRes.affectedRows === 0) {
        res.status(404).json({ error: 'Workout entry not found.', code: 'NOT_FOUND' });
        return;
      }

      const [rows] = await db.execute<WorkoutRow[]>(
        `SELECT id, workout_date, exercise, sets, reps, weight_kg, notes, created_at, updated_at
         FROM workouts
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [workoutId, session.userId]
      );

      const row = rows[0]!;
      res.json({
        workout: {
          id: Number(row.id),
          workoutDate: String(row.workout_date).slice(0, 10),
          exercise: row.exercise,
          sets: Number(row.sets),
          reps: Number(row.reps),
          weightKg: Number(row.weight_kg),
          notes: row.notes,
          createdAt:
            row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
          updatedAt:
            row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', sessionManager.requireCsrf, async (req, res, next) => {
    try {
      const workoutId = parsePositiveIntId(req.params.id);
      if (!workoutId) {
        res.status(400).json({ error: 'Invalid workout ID.', code: 'INVALID_ID' });
        return;
      }

      const [deleteRes] = await db.execute<ResultSetHeader>(
        'DELETE FROM workouts WHERE id = ? AND user_id = ?',
        [workoutId, req.authSession!.userId]
      );

      if (deleteRes.affectedRows === 0) {
        res.status(404).json({ error: 'Workout entry not found.', code: 'NOT_FOUND' });
        return;
      }

      res.json({ ok: true, deletedId: workoutId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
