import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type {
  DatabaseConnection,
  DatabaseExecutor,
  SqlParam,
} from '../../src/server/db/pool.ts';
import type { NotificationType, UnitSystem } from '../../src/shared/types.ts';

interface UserRecord {
  id: number;
  user_id: string;
  user_id_canonical: string;
  password_hash: string;
  unit_system: UnitSystem;
  created_at: Date;
}

interface SessionRecord {
  id: string;
  user_id: number;
  csrf_token: string;
  created_ip: string;
  user_agent: string;
  expires_at: Date;
  last_seen_at: Date;
}

interface WorkoutRecord {
  id: number;
  user_id: number;
  workout_date: string;
  exercise: string;
  sets: number;
  reps: number;
  weight_kg: number;
  notes: string;
  created_at: Date;
  updated_at: Date;
}

interface WeightRecord {
  id: number;
  user_id: number;
  recorded_date: string;
  weight_kg: number;
  note: string;
  created_at: Date;
}

interface HeightRecord {
  id: number;
  user_id: number;
  recorded_date: string;
  height_cm: number;
  note: string;
  created_at: Date;
}

interface ReminderRecord {
  user_id: number;
  enabled: boolean;
  reminder_time: string;
  timezone: string;
  snoozed_until: Date | null;
  height_snoozed_until: Date | null;
  last_weight_notified_date: string | null;
  last_height_notified_date: string | null;
}

interface NotificationRecord {
  id: number;
  user_id: number;
  type: NotificationType;
  title: string;
  body: string;
  action_path: string;
  trigger_date: string | null;
  is_read: boolean;
  dismissed_at: Date | null;
  push_sent: boolean;
  created_at: Date;
}

interface PushSubRecord {
  id: number;
  user_id: number;
  endpoint: string;
  endpoint_hash: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  last_success_at: Date | null;
}

/**
 * In-memory test double implementing `DatabaseExecutor` for full Express/SQL-query
 * integration tests without requiring a live MySQL daemon.
 * Validates parameterized placeholder usage and enforces Argon2id & ownership constraints.
 */
export class FakeMysqlDatabase implements DatabaseExecutor {
  users: UserRecord[] = [];
  sessions: SessionRecord[] = [];
  workouts: WorkoutRecord[] = [];
  weights: WeightRecord[] = [];
  heights: HeightRecord[] = [];
  reminders: ReminderRecord[] = [];
  notifications: NotificationRecord[] = [];
  pushSubs: PushSubRecord[] = [];
  executedSqlLog: { sql: string; params: SqlParam[] }[] = [];

  private nextUserId = 1;
  private nextWorkoutId = 1;
  private nextWeightId = 1;
  private nextHeightId = 1;
  private nextNotifId = 1;
  private nextPushId = 1;

  async execute<T extends RowDataPacket[] | ResultSetHeader>(
    sql: string,
    params: SqlParam[] = []
  ): Promise<[T, unknown]> {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    const placeholderCount = (normalized.match(/\?/g) ?? []).length;
    if (placeholderCount !== params.length) {
      throw new Error(
        `Prepared statement placeholder mismatch (${placeholderCount} vs ${params.length}): ${normalized}`
      );
    }
    this.executedSqlLog.push({ sql: normalized, params: [...params] });

    // USERS
    if (normalized.startsWith('INSERT INTO users')) {
      const [user_id, user_id_canonical, password_hash, unit_system] = params as [
        string,
        string,
        string,
        UnitSystem,
      ];
      if (!password_hash.startsWith('$argon2id$')) {
        throw new Error('CHECK constraint chk_users_argon2id violated');
      }
      if (this.users.some((u) => u.user_id_canonical === user_id_canonical)) {
        const err = new Error('Duplicate entry') as Error & { code: string };
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const id = this.nextUserId++;
      this.users.push({
        id,
        user_id,
        user_id_canonical,
        password_hash,
        unit_system,
        created_at: new Date(),
      });
      return [{ insertId: id, affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('SELECT id, user_id, user_id_canonical, password_hash')) {
      const [canonical] = params as [string];
      const rows = this.users.filter((u) => u.user_id_canonical === canonical).slice(0, 1);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('SELECT password_hash FROM users WHERE id = ?')) {
      const [uid] = params as [number];
      const rows = this.users
        .filter((u) => u.id === uid)
        .map((u) => ({ password_hash: u.password_hash }));
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('UPDATE users SET password_hash = ? WHERE id = ?')) {
      const [hash, uid] = params as [string, number];
      if (!hash.startsWith('$argon2id$')) {
        throw new Error('CHECK constraint chk_users_argon2id violated');
      }
      const u = this.users.find((x) => x.id === uid);
      if (u) u.password_hash = hash;
      return [{ affectedRows: u ? 1 : 0 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('UPDATE users SET unit_system = ? WHERE id = ?')) {
      const [unit, uid] = params as [UnitSystem, number];
      const u = this.users.find((x) => x.id === uid);
      if (u) u.unit_system = unit;
      return [{ affectedRows: u ? 1 : 0 } as ResultSetHeader as T, []];
    }

    // SESSIONS
    if (normalized.startsWith('INSERT INTO sessions')) {
      const [id, user_id, csrf_token, created_ip, user_agent, expires_at] = params as [
        string,
        number,
        string,
        string,
        string,
        Date,
      ];
      this.sessions.push({
        id,
        user_id,
        csrf_token,
        created_ip,
        user_agent,
        expires_at,
        last_seen_at: new Date(),
      });
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.includes('FROM sessions s INNER JOIN users u')) {
      const [sid] = params as [string];
      const s = this.sessions.find((x) => x.id === sid);
      if (!s) return [[] as unknown as T, []];
      const u = this.users.find((x) => x.id === s.user_id);
      if (!u) return [[] as unknown as T, []];
      return [
        [
          {
            session_id_hash: s.id,
            user_pk: u.id,
            user_id: u.user_id,
            unit_system: u.unit_system,
            user_created_at: u.created_at,
            csrf_token: s.csrf_token,
            expires_at: s.expires_at,
          },
        ] as unknown as T,
        [],
      ];
    }

    if (normalized.startsWith('UPDATE sessions SET last_seen_at')) {
      const [sid] = params as [string];
      const s = this.sessions.find((x) => x.id === sid);
      if (s) s.last_seen_at = new Date();
      return [{ affectedRows: s ? 1 : 0 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('DELETE FROM sessions WHERE id = ?')) {
      const [sid] = params as [string];
      const before = this.sessions.length;
      this.sessions = this.sessions.filter((s) => s.id !== sid);
      return [{ affectedRows: before - this.sessions.length } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('DELETE FROM sessions WHERE user_id = ? AND id <> ?')) {
      const [uid, keep] = params as [number, string];
      const before = this.sessions.length;
      this.sessions = this.sessions.filter((s) => !(s.user_id === uid && s.id !== keep));
      return [{ affectedRows: before - this.sessions.length } as ResultSetHeader as T, []];
    }

    // WORKOUTS
    if (normalized.startsWith('INSERT INTO workouts')) {
      const [user_id, workout_date, exercise, sets, reps, weight_kg, notes] = params as [
        number,
        string,
        string,
        number,
        number,
        number,
        string,
      ];
      const id = this.nextWorkoutId++;
      const now = new Date();
      this.workouts.push({
        id,
        user_id,
        workout_date,
        exercise,
        sets,
        reps,
        weight_kg,
        notes,
        created_at: now,
        updated_at: now,
      });
      return [{ insertId: id, affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.includes('FROM workouts WHERE user_id = ? ORDER BY')) {
      const [uid, limit] = params as [number, number];
      const rows = this.workouts
        .filter((w) => w.user_id === uid)
        .sort((a, b) => b.workout_date.localeCompare(a.workout_date) || b.id - a.id)
        .slice(0, limit);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('SELECT') && normalized.includes('FROM workouts WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const rows = this.workouts.filter((w) => w.id === id && w.user_id === uid);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('UPDATE workouts SET')) {
      const [workout_date, exercise, sets, reps, weight_kg, notes, id, uid] = params as [
        string,
        string,
        number,
        number,
        number,
        string,
        number,
        number,
      ];
      const w = this.workouts.find((x) => x.id === id && x.user_id === uid);
      if (w) {
        w.workout_date = workout_date;
        w.exercise = exercise;
        w.sets = sets;
        w.reps = reps;
        w.weight_kg = weight_kg;
        w.notes = notes;
        w.updated_at = new Date();
      }
      return [{ affectedRows: w ? 1 : 0 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('DELETE FROM workouts WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const before = this.workouts.length;
      this.workouts = this.workouts.filter((w) => !(w.id === id && w.user_id === uid));
      return [{ affectedRows: before - this.workouts.length } as ResultSetHeader as T, []];
    }

    // WEIGHT ENTRIES
    if (normalized.startsWith('INSERT INTO weight_entries')) {
      const [user_id, recorded_date, weight_kg, note] = params as [
        number,
        string,
        number,
        string,
      ];
      const id = this.nextWeightId++;
      this.weights.push({
        id,
        user_id,
        recorded_date,
        weight_kg,
        note,
        created_at: new Date(),
      });
      return [{ insertId: id, affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.includes('FROM weight_entries WHERE user_id = ? AND recorded_date = ?')) {
      const [uid, date] = params as [number, string];
      const cnt = this.weights.filter((w) => w.user_id === uid && w.recorded_date === date).length;
      return [[{ cnt }] as unknown as T, []];
    }

    if (normalized.includes('FROM weight_entries WHERE user_id = ? ORDER BY')) {
      const [uid, limit] = params as [number, number];
      const rows = this.weights
        .filter((w) => w.user_id === uid)
        .sort((a, b) => b.recorded_date.localeCompare(a.recorded_date) || b.id - a.id)
        .slice(0, limit);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('SELECT') && normalized.includes('FROM weight_entries WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const rows = this.weights.filter((w) => w.id === id && w.user_id === uid);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('DELETE FROM weight_entries WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const before = this.weights.length;
      this.weights = this.weights.filter((w) => !(w.id === id && w.user_id === uid));
      return [{ affectedRows: before - this.weights.length } as ResultSetHeader as T, []];
    }

    // HEIGHT ENTRIES
    if (normalized.startsWith('INSERT INTO height_entries')) {
      const [user_id, recorded_date, height_cm, note] = params as [
        number,
        string,
        number,
        string,
      ];
      const id = this.nextHeightId++;
      this.heights.push({
        id,
        user_id,
        recorded_date,
        height_cm,
        note,
        created_at: new Date(),
      });
      return [{ insertId: id, affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.includes('SELECT MAX(recorded_date) AS max_date FROM height_entries')) {
      const [uid] = params as [number];
      const dates = this.heights
        .filter((h) => h.user_id === uid)
        .map((h) => h.recorded_date)
        .sort();
      const max_date = dates.length > 0 ? dates[dates.length - 1]! : null;
      return [[{ max_date }] as unknown as T, []];
    }

    if (normalized.includes('FROM height_entries WHERE user_id = ? ORDER BY')) {
      const [uid, limit] = params as [number, number];
      const rows = this.heights
        .filter((h) => h.user_id === uid)
        .sort((a, b) => b.recorded_date.localeCompare(a.recorded_date) || b.id - a.id)
        .slice(0, limit);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('SELECT') && normalized.includes('FROM height_entries WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const rows = this.heights.filter((h) => h.id === id && h.user_id === uid);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('DELETE FROM height_entries WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const before = this.heights.length;
      this.heights = this.heights.filter((h) => !(h.id === id && h.user_id === uid));
      return [{ affectedRows: before - this.heights.length } as ResultSetHeader as T, []];
    }

    // REMINDER SETTINGS
    if (normalized.includes('FROM reminder_settings WHERE user_id = ?')) {
      const [uid] = params as [number];
      const rows = this.reminders.filter((r) => r.user_id === uid);
      return [rows as unknown as T, []];
    }

    if (normalized.startsWith('SELECT user_id FROM reminder_settings WHERE enabled = TRUE')) {
      const rows = this.reminders.filter((r) => r.enabled).map((r) => ({ user_id: r.user_id }));
      return [rows as unknown as T, []];
    }

    if (
      normalized.startsWith(
        'INSERT INTO reminder_settings (user_id, enabled, reminder_time, timezone)'
      )
    ) {
      if (normalized.includes('ON DUPLICATE KEY UPDATE')) {
        const [uid, enabled, reminder_time, timezone] = params as [
          number,
          boolean,
          string,
          string,
        ];
        const existing = this.reminders.find((r) => r.user_id === uid);
        if (existing) {
          existing.enabled = enabled;
          existing.reminder_time = reminder_time;
          existing.timezone = timezone;
        } else {
          this.reminders.push({
            user_id: uid,
            enabled,
            reminder_time,
            timezone,
            snoozed_until: null,
            height_snoozed_until: null,
            last_weight_notified_date: null,
            last_height_notified_date: null,
          });
        }
      } else if (params.length === 2) {
        const [uid, timezone] = params as [number, string];
        this.reminders.push({
          user_id: uid,
          enabled: true,
          reminder_time: '09:00',
          timezone,
          snoozed_until: null,
          height_snoozed_until: null,
          last_weight_notified_date: null,
          last_height_notified_date: null,
        });
      } else {
        const [uid] = params as [number];
        this.reminders.push({
          user_id: uid,
          enabled: true,
          reminder_time: '09:00',
          timezone: 'UTC',
          snoozed_until: null,
          height_snoozed_until: null,
          last_weight_notified_date: null,
          last_height_notified_date: null,
        });
      }
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('UPDATE reminder_settings SET')) {
      const uid = params[params.length - 1] as number;
      const r = this.reminders.find((x) => x.user_id === uid);
      if (!r) return [{ affectedRows: 0 } as ResultSetHeader as T, []];

      if (normalized.includes('last_weight_notified_date = ?, snoozed_until = NULL')) {
        r.last_weight_notified_date = params[0] as string;
        r.snoozed_until = null;
      } else if (
        normalized.includes('last_height_notified_date = ?, height_snoozed_until = NULL')
      ) {
        r.last_height_notified_date = params[0] as string;
        r.height_snoozed_until = null;
      } else if (normalized.includes('snoozed_until = NULL, height_snoozed_until = NULL')) {
        r.snoozed_until = null;
        r.height_snoozed_until = null;
      } else if (normalized.includes('SET snoozed_until = NULL WHERE')) {
        r.snoozed_until = null;
      } else if (normalized.includes('SET height_snoozed_until = NULL WHERE')) {
        r.height_snoozed_until = null;
      } else if (
        normalized.includes('snoozed_until = ?, height_snoozed_until = ?, last_weight_notified_date = NULL')
      ) {
        r.snoozed_until = params[0] as Date;
        r.height_snoozed_until = params[1] as Date;
        r.last_weight_notified_date = null;
        r.last_height_notified_date = null;
      } else if (
        normalized.includes('snoozed_until = ?, last_weight_notified_date = NULL')
      ) {
        r.snoozed_until = params[0] as Date;
        r.last_weight_notified_date = null;
      } else if (
        normalized.includes('height_snoozed_until = ?, last_height_notified_date = NULL')
      ) {
        r.height_snoozed_until = params[0] as Date;
        r.last_height_notified_date = null;
      }
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    // NOTIFICATIONS
    if (normalized.startsWith('INSERT INTO notifications')) {
      const [user_id, type, title, body, action_path, trigger_date, push_sent] = params as [
        number,
        NotificationType,
        string,
        string,
        string,
        string,
        boolean,
      ];
      const existing = this.notifications.find(
        (n) => n.user_id === user_id && n.type === type && n.trigger_date === trigger_date
      );
      if (existing) {
        existing.title = title;
        existing.body = body;
        existing.is_read = false;
        existing.dismissed_at = null;
        existing.push_sent = existing.push_sent || push_sent;
        existing.created_at = new Date();
      } else {
        this.notifications.push({
          id: this.nextNotifId++,
          user_id,
          type,
          title,
          body,
          action_path,
          trigger_date,
          is_read: false,
          dismissed_at: null,
          push_sent,
          created_at: new Date(),
        });
      }
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.includes('FROM notifications WHERE user_id = ? AND dismissed_at IS NULL')) {
      const [uid, limit] = params as [number, number];
      const rows = this.notifications
        .filter((n) => n.user_id === uid && n.dismissed_at === null)
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime() || b.id - a.id)
        .slice(0, limit);
      return [rows as unknown as T, []];
    }

    if (
      normalized.startsWith('UPDATE notifications SET is_read = TRUE, dismissed_at = COALESCE') &&
      normalized.includes("type = 'weight_reminder'")
    ) {
      const [uid, triggerDate] = params as [number, string];
      let cnt = 0;
      for (const n of this.notifications) {
        if (
          n.user_id === uid &&
          n.type === 'weight_reminder' &&
          n.trigger_date === triggerDate &&
          n.dismissed_at === null
        ) {
          n.is_read = true;
          n.dismissed_at = new Date();
          cnt++;
        }
      }
      return [{ affectedRows: cnt } as ResultSetHeader as T, []];
    }

    if (
      normalized.startsWith('UPDATE notifications SET is_read = TRUE, dismissed_at = COALESCE') &&
      normalized.includes("type = 'height_monthly_prompt'")
    ) {
      const [uid] = params as [number];
      let cnt = 0;
      for (const n of this.notifications) {
        if (
          n.user_id === uid &&
          n.type === 'height_monthly_prompt' &&
          n.dismissed_at === null
        ) {
          n.is_read = true;
          n.dismissed_at = new Date();
          cnt++;
        }
      }
      return [{ affectedRows: cnt } as ResultSetHeader as T, []];
    }

    if (normalized.includes("type = 'height_monthly_prompt' AND dismissed_at IS NULL")) {
      const [uid] = params as [number];
      let cnt = 0;
      for (const n of this.notifications) {
        if (
          n.user_id === uid &&
          n.type === 'height_monthly_prompt' &&
          n.dismissed_at === null
        ) {
          n.is_read = true;
          cnt++;
        }
      }
      return [{ affectedRows: cnt } as ResultSetHeader as T, []];
    }

    if (normalized.includes("AND type = 'weight_reminder' AND dismissed_at IS NULL")) {
      const [uid] = params as [number];
      for (const n of this.notifications) {
        if (n.user_id === uid && n.type === 'weight_reminder' && n.dismissed_at === null) {
          n.is_read = true;
        }
      }
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND dismissed_at IS NULL')) {
      const [uid] = params as [number];
      for (const n of this.notifications) {
        if (n.user_id === uid && n.dismissed_at === null) n.is_read = true;
      }
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?')) {
      const [id, uid] = params as [number, number];
      const n = this.notifications.find((x) => x.id === id && x.user_id === uid);
      if (n) n.is_read = true;
      return [{ affectedRows: n ? 1 : 0 } as ResultSetHeader as T, []];
    }

    if (
      normalized.startsWith(
        'UPDATE notifications SET is_read = TRUE, dismissed_at = CURRENT_TIMESTAMP(3) WHERE id = ? AND user_id = ?'
      )
    ) {
      const [id, uid] = params as [number, number];
      const n = this.notifications.find((x) => x.id === id && x.user_id === uid);
      if (n) {
        n.is_read = true;
        n.dismissed_at = new Date();
      }
      return [{ affectedRows: n ? 1 : 0 } as ResultSetHeader as T, []];
    }

    // PUSH SUBSCRIPTIONS
    if (normalized.startsWith('SELECT COUNT(*) AS cnt FROM push_subscriptions')) {
      const [uid] = params as [number];
      const cnt = this.pushSubs.filter((p) => p.user_id === uid).length;
      return [[{ cnt }] as unknown as T, []];
    }

    if (normalized.startsWith('INSERT INTO push_subscriptions')) {
      const [user_id, endpoint, endpoint_hash, p256dh, auth, user_agent] = params as [
        number,
        string,
        string,
        string,
        string,
        string,
      ];
      const existing = this.pushSubs.find(
        (p) => p.user_id === user_id && p.endpoint_hash === endpoint_hash
      );
      if (existing) {
        existing.p256dh = p256dh;
        existing.auth = auth;
        existing.user_agent = user_agent;
      } else {
        this.pushSubs.push({
          id: this.nextPushId++,
          user_id,
          endpoint,
          endpoint_hash,
          p256dh,
          auth,
          user_agent,
          last_success_at: null,
        });
      }
      return [{ affectedRows: 1 } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?')) {
      const [uid, hash] = params as [number, string];
      const before = this.pushSubs.length;
      this.pushSubs = this.pushSubs.filter((p) => !(p.user_id === uid && p.endpoint_hash === hash));
      return [{ affectedRows: before - this.pushSubs.length } as ResultSetHeader as T, []];
    }

    if (normalized.startsWith('DELETE FROM push_subscriptions WHERE user_id = ?')) {
      const [uid] = params as [number];
      const before = this.pushSubs.length;
      this.pushSubs = this.pushSubs.filter((p) => p.user_id !== uid);
      return [{ affectedRows: before - this.pushSubs.length } as ResultSetHeader as T, []];
    }

    throw new Error(`Unhandled SQL in FakeMysqlDatabase: ${normalized}`);
  }

  async getConnection(): Promise<DatabaseConnection> {
    return {
      execute: (sql, params) => this.execute(sql, params),
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    };
  }

  async end(): Promise<void> {}
}
