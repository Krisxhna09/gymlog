import crypto from 'node:crypto';
import webpush from 'web-push';
import type { RowDataPacket } from 'mysql2';
import type { DatabaseExecutor } from '../db/pool.ts';
import type { AppConfig } from '../config.ts';
import type { NotificationType, ReminderSettings } from '../../shared/types.ts';

export interface PushPayload {
  title: string;
  body: string;
  actionPath: string;
  tag: string;
}

export interface PushSubscriptionRecord {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushSender {
  readonly configured: boolean;
  readonly publicKey: string | null;
  sendToUser: (userId: number, payload: PushPayload) => Promise<number>;
}

interface ReminderRow extends RowDataPacket {
  user_id: number;
  enabled: number | boolean;
  reminder_time: string;
  timezone: string;
  snoozed_until: Date | string | null;
  height_snoozed_until: Date | string | null;
  last_weight_notified_date: string | null;
  last_height_notified_date: string | null;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface MaxDateRow extends RowDataPacket {
  max_date: string | null;
}

interface PushSubRow extends RowDataPacket {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function createPushSender(db: DatabaseExecutor, config: AppConfig): PushSender {
  const configured = Boolean(config.vapidPublicKey && config.vapidPrivateKey && config.vapidSubject);

  if (configured) {
    webpush.setVapidDetails(config.vapidSubject, config.vapidPublicKey, config.vapidPrivateKey);
  }

  return {
    configured,
    publicKey: configured ? config.vapidPublicKey : null,
    async sendToUser(userId: number, payload: PushPayload): Promise<number> {
      if (!configured) return 0;

      const [subs] = await db.execute<PushSubRow[]>(
        `SELECT id, endpoint, p256dh, auth
         FROM push_subscriptions
         WHERE user_id = ?`,
        [userId]
      );

      if (subs.length === 0) return 0;

      let sentCount = 0;
      const serialized = JSON.stringify(payload);

      for (const sub of subs) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            serialized,
            { TTL: 3600 }
          );
          sentCount++;
          await db.execute(
            'UPDATE push_subscriptions SET last_success_at = CURRENT_TIMESTAMP(3) WHERE id = ?',
            [sub.id]
          );
        } catch (err: unknown) {
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: unknown }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            await db.execute('DELETE FROM push_subscriptions WHERE id = ? AND user_id = ?', [
              sub.id,
              userId,
            ]);
          }
        }
      }

      return sentCount;
    },
  };
}

/**
 * Formats a UTC Date into YYYY-MM-DD and HH:MM in the given IANA timezone.
 */
export function getLocalDateAndTime(
  now: Date,
  timeZone: string
): { dateStr: string; timeStr: string } {
  let safeTz = 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    safeTz = timeZone;
  } catch {
    safeTz = 'UTC';
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(now);
  const map = new Map<string, string>();
  for (const p of parts) {
    if (p.type !== 'literal') map.set(p.type, p.value);
  }

  const year = map.get('year') ?? '1970';
  const month = map.get('month') ?? '01';
  const day = map.get('day') ?? '01';
  let hour = map.get('hour') ?? '00';
  if (hour === '24') hour = '00';
  const minute = map.get('minute') ?? '00';

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hour}:${minute}`,
  };
}

/**
 * Adds 1 calendar month to a YYYY-MM-DD date string, clamping day-of-month
 * (e.g. 2026-01-31 -> 2026-02-28).
 */
export function addOneCalendarMonth(dateStr: string): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number.parseInt(yStr!, 10);
  const month = Number.parseInt(mStr!, 10); // 1..12
  const day = Number.parseInt(dStr!, 10);

  const targetMonthZeroIdx = month; // next month (0-based = month)
  const probe = new Date(Date.UTC(year, targetMonthZeroIdx, 1));
  const targetYear = probe.getUTCFullYear();
  const targetMonth = probe.getUTCMonth(); // 0..11
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export function computeHeightPromptStatus(
  lastHeightDate: string | null,
  todayLocal: string
): {
  lastHeightDate: string | null;
  nextHeightDueDate: string | null;
  heightPromptDue: boolean;
} {
  if (!lastHeightDate) {
    return {
      lastHeightDate: null,
      nextHeightDueDate: todayLocal,
      heightPromptDue: true,
    };
  }
  const nextDue = addOneCalendarMonth(lastHeightDate);
  return {
    lastHeightDate,
    nextHeightDueDate: nextDue,
    heightPromptDue: todayLocal >= nextDue,
  };
}

function toIsoOrNull(val: Date | string | null): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : String(val);
}

function isFutureTimestamp(val: Date | string | null, nowMs: number): boolean {
  if (!val) return false;
  const ms = val instanceof Date ? val.getTime() : Date.parse(String(val));
  return Number.isFinite(ms) && ms > nowMs;
}

async function upsertDailyNotification(
  db: DatabaseExecutor,
  userId: number,
  type: NotificationType,
  title: string,
  body: string,
  actionPath: string,
  triggerDate: string,
  pushSent: boolean
): Promise<void> {
  await db.execute(
    `INSERT INTO notifications (user_id, type, title, body, action_path, trigger_date, is_read, dismissed_at, push_sent)
     VALUES (?, ?, ?, ?, ?, ?, FALSE, NULL, ?)
     ON DUPLICATE KEY UPDATE
       title = VALUES(title),
       body = VALUES(body),
       is_read = FALSE,
       dismissed_at = NULL,
       push_sent = push_sent OR VALUES(push_sent),
       created_at = CURRENT_TIMESTAMP(3)`,
    [userId, type, title, body, actionPath, triggerDate, pushSent]
  );
}

export async function getReminderSettingsForUser(
  db: DatabaseExecutor,
  userId: number,
  now: Date = new Date()
): Promise<ReminderSettings> {
  const [rows] = await db.execute<ReminderRow[]>(
    `SELECT user_id, enabled, reminder_time, timezone, snoozed_until, height_snoozed_until,
            last_weight_notified_date, last_height_notified_date
     FROM reminder_settings
     WHERE user_id = ?
     LIMIT 1`,
    [userId]
  );

  let row = rows[0];
  if (!row) {
    await db.execute(
      `INSERT INTO reminder_settings (user_id, enabled, reminder_time, timezone)
       VALUES (?, TRUE, '09:00', 'UTC')`,
      [userId]
    );
    row = {
      user_id: userId,
      enabled: true,
      reminder_time: '09:00',
      timezone: 'UTC',
      snoozed_until: null,
      height_snoozed_until: null,
      last_weight_notified_date: null,
      last_height_notified_date: null,
    } as ReminderRow;
  }

  const { dateStr: todayLocal } = getLocalDateAndTime(now, row.timezone);

  const [weightRows] = await db.execute<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM weight_entries
     WHERE user_id = ? AND recorded_date = ?`,
    [userId, todayLocal]
  );
  const loggedWeightToday = Number(weightRows[0]?.cnt ?? 0) > 0;

  const [heightRows] = await db.execute<MaxDateRow[]>(
    `SELECT MAX(recorded_date) AS max_date
     FROM height_entries
     WHERE user_id = ?`,
    [userId]
  );
  const lastHeightDate = heightRows[0]?.max_date ?? null;
  const heightStatus = computeHeightPromptStatus(lastHeightDate, todayLocal);

  return {
    enabled: Boolean(row.enabled),
    reminderTime: row.reminder_time,
    timezone: row.timezone,
    snoozedUntil: toIsoOrNull(row.snoozed_until),
    heightSnoozedUntil: toIsoOrNull(row.height_snoozed_until),
    lastWeightNotifiedDate: row.last_weight_notified_date,
    lastHeightNotifiedDate: row.last_height_notified_date,
    loggedWeightToday,
    lastHeightDate: heightStatus.lastHeightDate,
    nextHeightDueDate: heightStatus.nextHeightDueDate,
    heightPromptDue: heightStatus.heightPromptDue,
  };
}

/**
 * Evaluates weight and monthly height reminders for a single user at `now`.
 * Creates idempotent in-app notifications and dispatches Web Push notifications when due.
 */
export async function evaluateUserReminders(
  db: DatabaseExecutor,
  userId: number,
  pushSender: PushSender,
  now: Date = new Date()
): Promise<ReminderSettings> {
  const settings = await getReminderSettingsForUser(db, userId, now);
  const { dateStr: todayLocal, timeStr: nowTimeLocal } = getLocalDateAndTime(
    now,
    settings.timezone
  );
  const nowMs = now.getTime();

  // Auto-resolve weight reminder notification once user logs today's weight.
  if (settings.loggedWeightToday) {
    await db.execute(
      `UPDATE notifications
       SET is_read = TRUE, dismissed_at = COALESCE(dismissed_at, CURRENT_TIMESTAMP(3))
       WHERE user_id = ? AND type = 'weight_reminder' AND trigger_date = ? AND dismissed_at IS NULL`,
      [userId, todayLocal]
    );
  }

  // Auto-resolve monthly height prompt once user logs a height within the last month.
  if (!settings.heightPromptDue) {
    await db.execute(
      `UPDATE notifications
       SET is_read = TRUE, dismissed_at = COALESCE(dismissed_at, CURRENT_TIMESTAMP(3))
       WHERE user_id = ? AND type = 'height_monthly_prompt' AND dismissed_at IS NULL`,
      [userId]
    );
  }

  const globalSnoozed = isFutureTimestamp(settings.snoozedUntil, nowMs);
  const heightSnoozed = globalSnoozed || isFutureTimestamp(settings.heightSnoozedUntil, nowMs);

  // 1. Daily body-weight reminder
  if (
    settings.enabled &&
    !globalSnoozed &&
    !settings.loggedWeightToday &&
    nowTimeLocal >= settings.reminderTime &&
    settings.lastWeightNotifiedDate !== todayLocal
  ) {
    const title = 'Daily Weigh-In Reminder';
    const body = `You haven't logged your body weight yet today (reminder set for ${settings.reminderTime}).`;
    const sent = await pushSender.sendToUser(userId, {
      title,
      body,
      actionPath: '/measurements',
      tag: `gymlog-weight-${todayLocal}`,
    });

    await upsertDailyNotification(
      db,
      userId,
      'weight_reminder',
      title,
      body,
      '/measurements',
      todayLocal,
      sent > 0
    );

    await db.execute(
      `UPDATE reminder_settings
       SET last_weight_notified_date = ?, snoozed_until = NULL
       WHERE user_id = ?`,
      [todayLocal, userId]
    );

    settings.lastWeightNotifiedDate = todayLocal;
    settings.snoozedUntil = null;
  }

  // 2. Monthly height prompt (based on last height entry date + 1 calendar month)
  const heightDueDate = settings.nextHeightDueDate ?? todayLocal;
  const alreadyPromptedForCycle =
    settings.lastHeightNotifiedDate !== null &&
    settings.lastHeightNotifiedDate >= heightDueDate;

  if (
    settings.enabled &&
    !heightSnoozed &&
    settings.heightPromptDue &&
    !alreadyPromptedForCycle
  ) {
    const title = 'Monthly Height Check-In';
    const body = settings.lastHeightDate
      ? `It has been a month since your last height entry (${settings.lastHeightDate}). Log an updated measurement.`
      : 'Record your baseline height so Gymlog can track measurements and BMI accurately.';

    const sent = await pushSender.sendToUser(userId, {
      title,
      body,
      actionPath: '/measurements',
      tag: `gymlog-height-${todayLocal}`,
    });

    await upsertDailyNotification(
      db,
      userId,
      'height_monthly_prompt',
      title,
      body,
      '/measurements',
      todayLocal,
      sent > 0
    );

    await db.execute(
      `UPDATE reminder_settings
       SET last_height_notified_date = ?, height_snoozed_until = NULL
       WHERE user_id = ?`,
      [todayLocal, userId]
    );

    settings.lastHeightNotifiedDate = todayLocal;
    settings.heightSnoozedUntil = null;
  }

  return settings;
}

export async function evaluateAllDueReminders(
  db: DatabaseExecutor,
  pushSender: PushSender,
  now: Date = new Date()
): Promise<void> {
  const [users] = await db.execute<RowDataPacket[]>(
    'SELECT user_id FROM reminder_settings WHERE enabled = TRUE'
  );
  for (const row of users) {
    const uid = Number((row as { user_id: number }).user_id);
    if (Number.isInteger(uid) && uid > 0) {
      await evaluateUserReminders(db, uid, pushSender, now);
    }
  }
}

export function hashPushEndpoint(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint).digest('hex');
}
