import type {
  BootstrapPayload,
  HeightEntry,
  NotificationItem,
  ReminderSettings,
  UnitSystem,
  UserProfile,
  WeightEntry,
  WorkoutEntry,
} from '../../shared/types.ts';

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSeconds?: number;

  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let currentCsrfToken = '';
let rateLimitListener: ((seconds: number) => void) | null = null;

export function setCsrfToken(token: string): void {
  currentCsrfToken = token;
}

export function onRateLimit(cb: (seconds: number) => void): void {
  rateLimitListener = cb;
}

async function requestJson<T>(
  url: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify(options.body);
  }

  if (method !== 'GET' && method !== 'HEAD' && currentCsrfToken) {
    headers['X-CSRF-Token'] = currentCsrfToken;
  }

  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers,
    body: bodyStr,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok) {
    const retryAfter =
      typeof data.retryAfterSeconds === 'number'
        ? data.retryAfterSeconds
        : Number.parseInt(res.headers.get('Retry-After') ?? '0', 10) || undefined;

    if (res.status === 429 && retryAfter && rateLimitListener) {
      rateLimitListener(retryAfter);
    }

    throw new ApiError(
      res.status,
      typeof data.code === 'string' ? data.code : 'REQUEST_FAILED',
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      retryAfter
    );
  }

  if (typeof data.csrfToken === 'string') {
    setCsrfToken(data.csrfToken);
  }

  return data as T;
}

export const api = {
  bootstrap: () => requestJson<BootstrapPayload>('/api/bootstrap'),

  register: (payload: {
    userId: string;
    password: string;
    unitSystem: UnitSystem;
    timezone?: string;
  }) => requestJson<BootstrapPayload>('/api/auth/register', { method: 'POST', body: payload }),

  login: (payload: { userId: string; password: string }) =>
    requestJson<BootstrapPayload>('/api/auth/login', { method: 'POST', body: payload }),

  logout: () => requestJson<{ ok: boolean; csrfToken: string }>('/api/auth/logout', { method: 'POST', body: {} }),

  createWorkout: (payload: {
    workoutDate: string;
    exercise: string;
    sets: number;
    reps: number;
    weight: number;
    inputUnit: UnitSystem;
    notes: string;
  }) => requestJson<{ workout: WorkoutEntry }>('/api/workouts', { method: 'POST', body: payload }),

  updateWorkout: (
    id: number,
    payload: {
      workoutDate: string;
      exercise: string;
      sets: number;
      reps: number;
      weight: number;
      inputUnit: UnitSystem;
      notes: string;
    }
  ) => requestJson<{ workout: WorkoutEntry }>(`/api/workouts/${id}`, { method: 'PUT', body: payload }),

  deleteWorkout: (id: number) =>
    requestJson<{ ok: boolean; deletedId: number }>(`/api/workouts/${id}`, { method: 'DELETE', body: {} }),

  addWeight: (payload: {
    recordedDate: string;
    weight: number;
    inputUnit: UnitSystem;
    note: string;
  }) =>
    requestJson<{
      entry: WeightEntry;
      reminderSettings: ReminderSettings;
      notifications: NotificationItem[];
    }>('/api/measurements/weight', { method: 'POST', body: payload }),

  deleteWeight: (id: number) =>
    requestJson<{ ok: boolean; deletedId: number; reminderSettings: ReminderSettings }>(
      `/api/measurements/weight/${id}`,
      { method: 'DELETE', body: {} }
    ),

  addHeight: (payload: {
    recordedDate: string;
    heightCm?: number;
    feet?: number;
    inches?: number;
    inputUnit: UnitSystem;
    note: string;
  }) =>
    requestJson<{
      entry: HeightEntry;
      reminderSettings: ReminderSettings;
      notifications: NotificationItem[];
    }>('/api/measurements/height', { method: 'POST', body: payload }),

  deleteHeight: (id: number) =>
    requestJson<{ ok: boolean; deletedId: number; reminderSettings: ReminderSettings }>(
      `/api/measurements/height/${id}`,
      { method: 'DELETE', body: {} }
    ),

  updateReminderSettings: (payload: {
    enabled: boolean;
    reminderTime: string;
    timezone: string;
  }) =>
    requestJson<{ reminderSettings: ReminderSettings; notifications: NotificationItem[] }>(
      '/api/reminders/settings',
      { method: 'PUT', body: payload }
    ),

  snoozeReminders: (payload: {
    action?: 'snooze' | 'resume';
    minutes?: number;
    untilTomorrow?: boolean;
    target?: 'all' | 'weight' | 'height';
  }) =>
    requestJson<{ reminderSettings: ReminderSettings; notifications: NotificationItem[] }>(
      '/api/reminders/snooze',
      { method: 'POST', body: payload }
    ),

  syncNotifications: () =>
    requestJson<{ reminderSettings: ReminderSettings; notifications: NotificationItem[] }>(
      '/api/notifications/sync',
      { method: 'POST', body: {} }
    ),

  markNotificationRead: (id: number) =>
    requestJson<{ notifications: NotificationItem[] }>(`/api/notifications/${id}/read`, {
      method: 'POST',
      body: {},
    }),

  dismissNotification: (id: number) =>
    requestJson<{ notifications: NotificationItem[] }>(`/api/notifications/${id}/dismiss`, {
      method: 'POST',
      body: {},
    }),

  markAllNotificationsRead: () =>
    requestJson<{ notifications: NotificationItem[] }>('/api/notifications/read-all', {
      method: 'POST',
      body: {},
    }),

  subscribePush: (sub: PushSubscriptionJSON) =>
    requestJson<{ ok: boolean; pushSubscriptionCount: number }>('/api/push/subscribe', {
      method: 'POST',
      body: {
        endpoint: sub.endpoint,
        keys: sub.keys,
      },
    }),

  unsubscribePush: (endpoint?: string) =>
    requestJson<{ ok: boolean; pushSubscriptionCount: number }>('/api/push/subscribe', {
      method: 'DELETE',
      body: endpoint ? { endpoint } : {},
    }),

  testPush: () =>
    requestJson<{ ok: boolean; sentCount: number }>('/api/push/test', {
      method: 'POST',
      body: {},
    }),

  updateUnits: (unitSystem: UnitSystem) =>
    requestJson<{ user: UserProfile }>('/api/account/units', {
      method: 'PUT',
      body: { unitSystem },
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    requestJson<{ ok: boolean; csrfToken: string }>('/api/account/password', {
      method: 'PUT',
      body: payload,
    }),

  revokeOtherSessions: () =>
    requestJson<{ ok: boolean }>('/api/account/sessions/revoke-others', {
      method: 'POST',
      body: {},
    }),
};
