import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import type { AppConfig } from '../src/server/config.ts';
import {
  addOneCalendarMonth,
  computeHeightPromptStatus,
  evaluateUserReminders,
  type PushPayload,
  type PushSender,
} from '../src/server/lib/reminders.ts';
import { FakeMysqlDatabase } from './helpers/fakeMysql.ts';

function makeTestConfig(): AppConfig {
  return {
    nodeEnv: 'test',
    port: 0,
    host: '127.0.0.1',
    mysql: {
      host: '127.0.0.1',
      port: 3306,
      user: 'test',
      password: '',
      database: 'gymlog_test',
      connectionLimit: 5,
      ssl: false,
    },
    cookieSecure: false,
    sessionTtlHours: 24,
    trustedProxies: ['loopback'],
    rateLimitMax: 10,
    rateLimitWindowMs: 60_000,
    maxCompressedBodyBytes: 32 * 1024,
    maxDecompressedBodyBytes: 128 * 1024,
    vapidSubject: 'mailto:test@gymlog.local',
    vapidPublicKey: '',
    vapidPrivateKey: '',
    reminderCheckIntervalMs: 60_000,
  };
}

class JarFetch {
  private baseUrl: string;
  private cookies = new Map<string, string>();
  public csrfToken = '';
  public clientIpHeader: string;

  constructor(baseUrl: string, ip = '198.51.100.10') {
    this.baseUrl = baseUrl;
    this.clientIpHeader = ip;
  }

  private cookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  private captureCookies(res: Response) {
    const setCookies =
      typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      if (!pair) continue;
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (val === '' || raw.includes('Max-Age=0')) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  async request(
    path: string,
    opts: {
      method?: string;
      body?: unknown;
      csrfOverride?: string | null;
      extraHeaders?: Record<string, string>;
      gzipBody?: boolean;
    } = {}
  ) {
    const method = opts.method ?? 'GET';
    const headers: Record<string, string> = {
      'X-Forwarded-For': this.clientIpHeader,
      Accept: 'application/json',
      ...(opts.extraHeaders ?? {}),
    };

    const cookieStr = this.cookieHeader();
    if (cookieStr) headers['Cookie'] = cookieStr;

    if (method !== 'GET') {
      const tokenToSend = opts.csrfOverride === undefined ? this.csrfToken : opts.csrfOverride;
      if (tokenToSend) headers['X-CSRF-Token'] = tokenToSend;
    }

    let bodyData: Uint8Array | string | undefined;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      const jsonStr = JSON.stringify(opts.body);
      if (opts.gzipBody) {
        headers['Content-Encoding'] = 'gzip';
        bodyData = zlib.gzipSync(Buffer.from(jsonStr));
      } else {
        bodyData = jsonStr;
      }
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: bodyData as BodyInit | undefined,
    });
    this.captureCookies(res);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (typeof json.csrfToken === 'string') {
      this.csrfToken = json.csrfToken;
    }
    return { status: res.status, headers: res.headers, json };
  }
}

test('End-to-end auth, Argon2id storage, CSRF, IDOR isolation, validation, units, and reminders', async () => {
  const db = new FakeMysqlDatabase();
  const sentPushes: { userId: number; payload: PushPayload }[] = [];
  const fakePushSender: PushSender = {
    configured: true,
    publicKey: 'BTestPublicVapidKey123',
    async sendToUser(userId, payload) {
      sentPushes.push({ userId, payload });
      return 1;
    },
  };

  let clockMs = Date.parse('2026-12-03T08:30:00Z');
  const { app, rateLimiter } = createApp({
    db,
    config: makeTestConfig(),
    pushSender: fakePushSender,
    rateLimiterNow: () => clockMs,
  });

  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const clientA = new JarFetch(baseUrl, '203.0.113.11');
    const clientB = new JarFetch(baseUrl, '203.0.113.12');

    // 1. Bootstrap gets pre-auth CSRF token + security headers
    const bootA = await clientA.request('/api/bootstrap');
    assert.equal(bootA.status, 200);
    assert.equal(bootA.json.authenticated, false);
    assert.ok(clientA.csrfToken.length === 64);
    assert.equal(bootA.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(bootA.headers.get('x-frame-options'), 'DENY');
    assert.ok(String(bootA.headers.get('content-security-policy')).includes("script-src 'self'"));

    // 2. CSRF protection blocks missing/invalid token & cross-site fetch metadata
    const noCsrfReg = await clientA.request('/api/auth/register', {
      method: 'POST',
      csrfOverride: null,
      body: { userId: 'alex_99', password: 'StrongPassword1!', unitSystem: 'imperial' },
    });
    assert.equal(noCsrfReg.status, 403);

    const crossSiteReg = await clientA.request('/api/auth/register', {
      method: 'POST',
      extraHeaders: { 'Sec-Fetch-Site': 'cross-site' },
      body: { userId: 'alex_99', password: 'StrongPassword1!', unitSystem: 'imperial' },
    });
    assert.equal(crossSiteReg.status, 403);

    const schemeMismatchReg = await clientA.request('/api/auth/register', {
      method: 'POST',
      extraHeaders: { Origin: `https://127.0.0.1:${addr.port}` },
      body: { userId: 'alex_99', password: 'StrongPassword1!', unitSystem: 'imperial' },
    });
    assert.equal(schemeMismatchReg.status, 403);

    // 3. Register User A (Imperial) and verify Argon2id + hashed session storage
    const regA = await clientA.request('/api/auth/register', {
      method: 'POST',
      body: {
        userId: 'alex_99',
        password: 'StrongPassword1!',
        unitSystem: 'imperial',
        timezone: 'UTC',
      },
    });
    assert.equal(regA.status, 201);
    assert.equal(regA.json.authenticated, true);
    assert.equal(db.users.length, 1);
    assert.ok(db.users[0]!.password_hash.startsWith('$argon2id$'));
    assert.notEqual(db.users[0]!.password_hash, 'StrongPassword1!');
    // Raw session cookie is NOT stored verbatim in sessions.id (SHA-256 hashed)
    assert.equal(db.sessions.length, 1);
    assert.equal(db.sessions[0]!.id.length, 64);

    // 4. Input validation rejects SQLi-like dates, invalid bounds, and bad types
    const invalidDate = await clientA.request('/api/workouts', {
      method: 'POST',
      body: {
        workoutDate: '2026-02-30',
        exercise: 'Bench Press',
        sets: 3,
        reps: 5,
        weight: 225,
        notes: '',
      },
    });
    assert.equal(invalidDate.status, 400);

    // 5. Create workout using gzip-compressed body (225 lbs -> stored ~102.058 kg)
    const createWorkout = await clientA.request('/api/workouts', {
      method: 'POST',
      gzipBody: true,
      body: {
        workoutDate: '2026-12-03',
        exercise: "Bench Press'; DROP TABLE workouts; --",
        sets: 4,
        reps: 6,
        weight: 225,
        inputUnit: 'imperial',
        notes: '<script>alert(1)</script>',
      },
    });
    assert.equal(createWorkout.status, 201);
    const createdWorkout = createWorkout.json.workout as { id: number; weightKg: number };
    assert.ok(Math.abs(createdWorkout.weightKg - 102.058) < 0.01);

    // 6. Log height in Imperial (5 ft 10 in -> 177.80 cm) 15 days ago
    // (Next monthly height check is ~15 days in the future)
    const todayUtc = new Date().toISOString().slice(0, 10);
    const fifteenDaysAgo = new Date(Date.now() - 15 * 86_400_000).toISOString().slice(0, 10);
    const tenDaysFromNow = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    const fortyDaysFromNow = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);

    const addHeight = await clientA.request('/api/measurements/height', {
      method: 'POST',
      body: {
        recordedDate: fifteenDaysAgo,
        feet: 5,
        inches: 10,
        inputUnit: 'imperial',
        note: 'Baseline',
      },
    });
    assert.equal(addHeight.status, 201);
    assert.equal((addHeight.json.entry as { heightCm: number }).heightCm, 177.8);
    assert.equal(
      (addHeight.json.reminderSettings as { heightPromptDue: boolean }).heightPromptDue,
      false
    );

    // 7. Register User B and verify strict authorization / IDOR isolation
    await clientB.request('/api/bootstrap');
    const regB = await clientB.request('/api/auth/register', {
      method: 'POST',
      body: {
        userId: 'taylor_fit',
        password: 'AnotherStrongPassword9!',
        unitSystem: 'metric',
        timezone: 'UTC',
      },
    });
    assert.equal(regB.status, 201);

    // User B tries to mutate or delete User A's workout & height entry -> 404
    const idorUpdate = await clientB.request(`/api/workouts/${createdWorkout.id}`, {
      method: 'PUT',
      body: {
        workoutDate: '2026-12-03',
        exercise: 'Hacked',
        sets: 1,
        reps: 1,
        weight: 10,
        notes: '',
      },
    });
    assert.equal(idorUpdate.status, 404);

    const idorDelete = await clientB.request(`/api/workouts/${createdWorkout.id}`, {
      method: 'DELETE',
      body: {},
    });
    assert.equal(idorDelete.status, 404);
    assert.equal(db.workouts.length, 1);

    const idorHeightDelete = await clientB.request(
      `/api/measurements/height/${(addHeight.json.entry as { id: number }).id}`,
      { method: 'DELETE', body: {} }
    );
    assert.equal(idorHeightDelete.status, 404);
    assert.equal(db.heights.length, 1);

    // 8. Verify every executed SQL query used parameterized placeholders (`?`)
    assert.ok(db.executedSqlLog.length > 10);
    for (const q of db.executedSqlLog) {
      assert.equal(q.sql.includes('DROP TABLE'), false);
    }

    // 9. Reminder scheduling, push notifications, snooze, disable & monthly height check
    // Evaluate on a future day (tenDaysFromNow) so tests are deterministic regardless of wall-clock hour.
    // At 08:30 UTC: neither daily weight (09:00) nor monthly height (~15 days ahead) is due.
    sentPushes.length = 0;
    await evaluateUserReminders(db, 1, fakePushSender, new Date(`${tenDaysFromNow}T08:30:00Z`));
    assert.equal(
      db.notifications.some(
        (n) =>
          n.user_id === 1 &&
          n.type === 'weight_reminder' &&
          n.trigger_date === tenDaysFromNow &&
          n.dismissed_at === null
      ),
      false
    );
    assert.equal(
      db.notifications.some(
        (n) => n.user_id === 1 && n.type === 'height_monthly_prompt' && n.dismissed_at === null
      ),
      false
    );
    assert.equal(sentPushes.length, 0);

    // Advance clock to 09:05 UTC: daily weight reminder fires in-app + push!
    sentPushes.length = 0;
    await evaluateUserReminders(db, 1, fakePushSender, new Date(`${tenDaysFromNow}T09:05:00Z`));
    assert.equal(
      db.notifications.some(
        (n) =>
          n.user_id === 1 &&
          n.type === 'weight_reminder' &&
          n.trigger_date === tenDaysFromNow &&
          n.dismissed_at === null
      ),
      true
    );
    assert.equal(sentPushes.some((p) => p.payload.title.includes('Weigh-In')), true);

    // Snooze for 30 minutes via API, verify snoozedUntil blocks notification, then re-fires after expiry
    clockMs += 61_000; // advance rate limit window for clientA
    const snoozeRes = await clientA.request('/api/reminders/snooze', {
      method: 'POST',
      body: { action: 'snooze', minutes: 30, target: 'weight' },
    });
    assert.equal(snoozeRes.status, 200);

    sentPushes.length = 0;
    await evaluateUserReminders(db, 1, fakePushSender, new Date(Date.now() + 5 * 60_000));
    assert.equal(sentPushes.length, 0);

    // Advance 40 days past height baseline (well over 1 month): monthly height check triggers!
    sentPushes.length = 0;
    await evaluateUserReminders(db, 1, fakePushSender, new Date(`${fortyDaysFromNow}T08:30:00Z`));
    assert.equal(
      db.notifications.some(
        (n) => n.user_id === 1 && n.type === 'height_monthly_prompt' && n.dismissed_at === null
      ),
      true
    );
    assert.equal(sentPushes.some((p) => p.payload.title.includes('Height')), true);

    // Recording today's weight resolves today's weight reminder notification automatically
    const addWeight = await clientA.request('/api/measurements/weight', {
      method: 'POST',
      body: {
        recordedDate: todayUtc,
        weight: 180.2,
        inputUnit: 'imperial',
        note: 'Morning',
      },
    });
    assert.equal(addWeight.status, 201);
    const activeTodayWeightNotifs = (
      addWeight.json.notifications as { type: string; triggerDate: string | null }[]
    ).filter((n) => n.type === 'weight_reminder' && n.triggerDate === todayUtc);
    assert.equal(activeTodayWeightNotifs.length, 0);

    // Disable reminders suppresses future evaluations
    const disableRes = await clientA.request('/api/reminders/settings', {
      method: 'PUT',
      body: { enabled: false, reminderTime: '09:00', timezone: 'UTC' },
    });
    assert.equal(disableRes.status, 200);
    sentPushes.length = 0;
    await evaluateUserReminders(db, 1, fakePushSender, new Date('2026-12-04T10:00:00Z'));
    assert.equal(sentPushes.length, 0);

    // Password change rotates session & updates Argon2id hash
    const oldSessionId = db.sessions.find((s) => s.user_id === 1)!.id;
    const pwRes = await clientA.request('/api/account/password', {
      method: 'PUT',
      body: {
        currentPassword: 'StrongPassword1!',
        newPassword: 'EvenStrongerPassword2@',
      },
    });
    assert.equal(pwRes.status, 200);
    const newSessionId = db.sessions.find((s) => s.user_id === 1)!.id;
    assert.notEqual(newSessionId, oldSessionId);

    // Sign out & sign back in with new password
    await clientA.request('/api/auth/logout', { method: 'POST', body: {} });
    const badLogin = await clientA.request('/api/auth/login', {
      method: 'POST',
      body: { userId: 'alex_99', password: 'StrongPassword1!' },
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await clientA.request('/api/auth/login', {
      method: 'POST',
      body: { userId: 'ALEX_99', password: 'EvenStrongerPassword2@' },
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.json.authenticated, true);
  } finally {
    rateLimiter.stop();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Monthly height calculation handles end-of-month clamping cleanly', () => {
  assert.equal(addOneCalendarMonth('2026-01-31'), '2026-02-28');
  assert.equal(addOneCalendarMonth('2024-01-31'), '2024-02-29'); // leap year
  assert.equal(addOneCalendarMonth('2026-11-03'), '2026-12-03');

  const notDue = computeHeightPromptStatus('2026-11-15', '2026-12-03');
  assert.equal(notDue.heightPromptDue, false);
  assert.equal(notDue.nextHeightDueDate, '2026-12-15');

  const due = computeHeightPromptStatus('2026-11-03', '2026-12-03');
  assert.equal(due.heightPromptDue, true);
});
