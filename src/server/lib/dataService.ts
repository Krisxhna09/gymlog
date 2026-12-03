import type { RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type {
  BootstrapPayload,
  HeightEntry,
  NotificationItem,
  UserProfile,
  WeightEntry,
  WorkoutEntry,
} from '../../shared/types.ts';
import type { AuthenticatedSession } from '../middleware/security.ts';
import { evaluateUserReminders, type PushSender } from './reminders.ts';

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

interface NotificationRow extends RowDataPacket {
  id: number;
  type: 'weight_reminder' | 'height_monthly_prompt' | 'system';
  title: string;
  body: string;
  action_path: string;
  trigger_date: string | null;
  is_read: number | boolean;
  push_sent: number | boolean;
  created_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

function toIsoString(val: Date | string): string {
  if (val instanceof Date) return val.toISOString();
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : String(val);
}

export async function listUserWorkouts(
  db: DatabaseExecutor,
  userId: number,
  limit = 500
): Promise<WorkoutEntry[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
  const [rows] = await db.execute<WorkoutRow[]>(
    `SELECT id, workout_date, exercise, sets, reps, weight_kg, notes, created_at, updated_at
     FROM workouts
     WHERE user_id = ?
     ORDER BY workout_date DESC, id DESC
     LIMIT ?`,
    [userId, safeLimit]
  );

  return rows.map((r) => ({
    id: Number(r.id),
    workoutDate: String(r.workout_date).slice(0, 10),
    exercise: r.exercise,
    sets: Number(r.sets),
    reps: Number(r.reps),
    weightKg: Number(r.weight_kg),
    notes: r.notes,
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
  }));
}

export async function listUserWeights(
  db: DatabaseExecutor,
  userId: number,
  limit = 500
): Promise<WeightEntry[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
  const [rows] = await db.execute<WeightRow[]>(
    `SELECT id, recorded_date, weight_kg, note, created_at
     FROM weight_entries
     WHERE user_id = ?
     ORDER BY recorded_date DESC, created_at DESC, id DESC
     LIMIT ?`,
    [userId, safeLimit]
  );

  return rows.map((r) => ({
    id: Number(r.id),
    recordedDate: String(r.recorded_date).slice(0, 10),
    weightKg: Number(r.weight_kg),
    note: r.note,
    createdAt: toIsoString(r.created_at),
  }));
}

export async function listUserHeights(
  db: DatabaseExecutor,
  userId: number,
  limit = 200
): Promise<HeightEntry[]> {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
  const [rows] = await db.execute<HeightRow[]>(
    `SELECT id, recorded_date, height_cm, note, created_at
     FROM height_entries
     WHERE user_id = ?
     ORDER BY recorded_date DESC, created_at DESC, id DESC
     LIMIT ?`,
    [userId, safeLimit]
  );

  return rows.map((r) => ({
    id: Number(r.id),
    recordedDate: String(r.recorded_date).slice(0, 10),
    heightCm: Number(r.height_cm),
    note: r.note,
    createdAt: toIsoString(r.created_at),
  }));
}

export async function listUserNotifications(
  db: DatabaseExecutor,
  userId: number,
  limit = 50
): Promise<NotificationItem[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const [rows] = await db.execute<NotificationRow[]>(
    `SELECT id, type, title, body, action_path, trigger_date, is_read, push_sent, created_at
     FROM notifications
     WHERE user_id = ? AND dismissed_at IS NULL
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [userId, safeLimit]
  );

  return rows.map((r) => ({
    id: Number(r.id),
    type: r.type,
    title: r.title,
    body: r.body,
    actionPath: r.action_path,
    triggerDate: r.trigger_date ? String(r.trigger_date).slice(0, 10) : null,
    isRead: Boolean(r.is_read),
    pushSent: Boolean(r.push_sent),
    createdAt: toIsoString(r.created_at),
  }));
}

export async function buildAuthenticatedBootstrap(
  db: DatabaseExecutor,
  session: AuthenticatedSession,
  pushSender: PushSender,
  now: Date = new Date()
): Promise<BootstrapPayload> {
  const reminderSettings = await evaluateUserReminders(db, session.userId, pushSender, now);
  const [workouts, weights, heights, notifications, pushCountRes] = await Promise.all([
    listUserWorkouts(db, session.userId),
    listUserWeights(db, session.userId),
    listUserHeights(db, session.userId),
    listUserNotifications(db, session.userId),
    db.execute<CountRow[]>(
      'SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?',
      [session.userId]
    ),
  ]);

  const user: UserProfile = {
    id: session.userId,
    userId: session.userHandle,
    unitSystem: session.unitSystem,
    createdAt: session.userCreatedAt,
  };

  return {
    authenticated: true,
    csrfToken: session.csrfToken,
    pushConfigured: pushSender.configured,
    vapidPublicKey: pushSender.publicKey,
    user,
    workouts,
    weights,
    heights,
    reminderSettings,
    notifications,
    pushSubscriptionCount: Number(pushCountRes[0][0]?.cnt ?? 0),
  };
}
