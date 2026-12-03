import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, Check, Clock, Play, Send, Trash2 } from 'lucide-react';
import type { NotificationItem, ReminderSettings } from '../../shared/types.ts';

interface RemindersViewProps {
  reminderSettings: ReminderSettings | null;
  notifications: NotificationItem[];
  pushConfigured: boolean;
  vapidPublicKey: string | null;
  pushSubscriptionCount: number;
  onUpdateSettings: (payload: {
    enabled: boolean;
    reminderTime: string;
    timezone: string;
  }) => Promise<void>;
  onSnooze: (payload: {
    action?: 'snooze' | 'resume';
    minutes?: number;
    untilTomorrow?: boolean;
    target?: 'all' | 'weight' | 'height';
  }) => Promise<void>;
  onEnablePush: () => Promise<void>;
  onDisablePush: () => Promise<void>;
  onTestPush: () => Promise<void>;
  onMarkRead: (id: number) => Promise<void>;
  onDismissNotification: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onNavigateMeasurements: () => void;
}

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminderSettings,
  notifications,
  pushConfigured,
  pushSubscriptionCount,
  onUpdateSettings,
  onSnooze,
  onEnablePush,
  onDisablePush,
  onTestPush,
  onMarkRead,
  onDismissNotification,
  onMarkAllRead,
  onNavigateMeasurements,
}) => {
  const [enabled, setEnabled] = useState(reminderSettings?.enabled ?? true);
  const [reminderTime, setReminderTime] = useState(reminderSettings?.reminderTime ?? '09:00');
  const [timezone, setTimezone] = useState(reminderSettings?.timezone ?? 'UTC');
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!reminderSettings) return;
    setEnabled(reminderSettings.enabled);
    setReminderTime(reminderSettings.reminderTime);
    setTimezone(reminderSettings.timezone);
  }, [reminderSettings]);

  const timezoneOptions = useMemo(() => {
    try {
      const intlWithSupported = Intl as typeof Intl & {
        supportedValuesOf?: (key: string) => string[];
      };
      if (typeof intlWithSupported.supportedValuesOf === 'function') {
        const list = intlWithSupported.supportedValuesOf('timeZone');
        return list.includes('UTC') ? list : ['UTC', ...list];
      }
    } catch {
      // Fallback below
    }
    return FALLBACK_TIMEZONES;
  }, []);

  const pushSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const browserPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  const handleToggleMaster = async () => {
    const prevEnabled = enabled;
    const nextEnabled = !prevEnabled;
    setEnabled(nextEnabled);
    setSaving(true);
    try {
      await onUpdateSettings({ enabled: nextEnabled, reminderTime, timezone });
    } catch {
      setEnabled(prevEnabled);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings({ enabled, reminderTime, timezone });
    } catch {
      // Toast error handled by parent
    } finally {
      setSaving(false);
    }
  };

  const detectLocalTimezone = () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setTimezone(tz);
    } catch {
      // Ignore
    }
  };

  const snoozedUntilMs = reminderSettings?.snoozedUntil
    ? Date.parse(reminderSettings.snoozedUntil)
    : 0;
  const isSnoozed = Number.isFinite(snoozedUntilMs) && snoozedUntilMs > Date.now();

  const heightSnoozedMs = reminderSettings?.heightSnoozedUntil
    ? Date.parse(reminderSettings.heightSnoozedUntil)
    : 0;
  const isHeightSnoozed = Number.isFinite(heightSnoozedMs) && heightSnoozedMs > Date.now();

  return (
    <div className="form-stack" style={{ gap: 20 }}>
      <section className="grid-2">
        {/* Daily Weigh-in & Master Toggle */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Reminder Schedule &amp; Controls</h2>
              <p className="card-subtitle">
                Sends an in-app and push notification if today’s weight isn’t logged by your chosen time
              </p>
            </div>
            {enabled ? (
              isSnoozed ? (
                <span className="badge badge-amber">Snoozed</span>
              ) : (
                <span className="badge badge-volt">Active</span>
              )
            ) : (
              <span className="badge badge-neutral">Disabled</span>
            )}
          </div>

          <div className="form-stack">
            <div className="switch-row">
              <div>
                <div style={{ fontWeight: 600 }}>Enable Reminders</div>
                <div className="field-hint">
                  Master switch for daily weigh-in and monthly height prompts
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label="Enable reminders"
                className="switch"
                disabled={saving}
                onClick={handleToggleMaster}
              >
                <span className="switch-thumb" />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSaveSchedule}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="reminder-time">Daily Reminder Time</label>
                  <input
                    id="reminder-time"
                    className="input mono"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="reminder-tz">Timezone</label>
                  <select
                    id="reminder-tz"
                    className="select mono"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  >
                    {!timezoneOptions.includes(timezone) && (
                      <option value={timezone}>{timezone}</option>
                    )}
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Check size={16} /> {saving ? 'Saving...' : 'Save Schedule'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={detectLocalTimezone}
                >
                  Use Browser Timezone
                </button>
              </div>
            </form>

            {/* Snooze Controls */}
            <div
              style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>Snooze Reminders</span>
                {isSnoozed && (
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent-amber)' }}>
                    Until {new Date(snoozedUntilMs).toLocaleString()}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSnooze({ action: 'snooze', minutes: 15, target: 'all' })}
                >
                  <Clock size={14} /> 15 min
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSnooze({ action: 'snooze', minutes: 60, target: 'all' })}
                >
                  <Clock size={14} /> 1 hour
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSnooze({ action: 'snooze', minutes: 240, target: 'all' })}
                >
                  <Clock size={14} /> 4 hours
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSnooze({ action: 'snooze', untilTomorrow: true, target: 'all' })}
                >
                  <BellOff size={14} /> Until Tomorrow
                </button>
                {(isSnoozed || isHeightSnoozed) && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onSnooze({ action: 'resume', target: 'all' })}
                  >
                    <Play size={14} /> Resume Now
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Web Push & Monthly Height Status */}
        <div className="form-stack" style={{ gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Web Push Notifications</h2>
                <p className="card-subtitle">
                  Receive OS-level push alerts even when Gymlog is closed
                </p>
              </div>
              {pushSubscriptionCount > 0 ? (
                <span className="badge badge-emerald">
                  {pushSubscriptionCount} {pushSubscriptionCount === 1 ? 'Device' : 'Devices'}
                </span>
              ) : (
                <span className="badge badge-neutral">Not Subscribed</span>
              )}
            </div>

            <div className="form-stack">
              <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                <div>
                  Server VAPID status:{' '}
                  <strong style={{ color: pushConfigured ? 'var(--accent-emerald)' : 'var(--accent-amber)' }}>
                    {pushConfigured ? 'Configured' : 'Not configured on server'}
                  </strong>
                </div>
                <div>
                  Browser permission:{' '}
                  <strong className="mono">{browserPermission}</strong>
                </div>
              </div>

              {!pushConfigured && (
                <div className="alert alert-amber">
                  <span>
                    Generate VAPID keys with <code className="mono">npm run generate:vapid</code> and
                    set <code className="mono">VAPID_PUBLIC_KEY</code>,{' '}
                    <code className="mono">VAPID_PRIVATE_KEY</code>, and{' '}
                    <code className="mono">VAPID_SUBJECT</code> in <code className="mono">.env</code>{' '}
                    to enable Web Push delivery. In-app reminders remain active!
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!pushConfigured || !pushSupported || pushBusy}
                  onClick={async () => {
                    setPushBusy(true);
                    try {
                      await onEnablePush();
                    } finally {
                      setPushBusy(false);
                    }
                  }}
                >
                  <Bell size={14} /> Enable Push on This Browser
                </button>

                {pushSubscriptionCount > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!pushConfigured || pushBusy}
                      onClick={async () => {
                        setPushBusy(true);
                        try {
                          await onTestPush();
                        } finally {
                          setPushBusy(false);
                        }
                      }}
                    >
                      <Send size={14} /> Send Test Push
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={pushBusy}
                      onClick={async () => {
                        setPushBusy(true);
                        try {
                          await onDisablePush();
                        } finally {
                          setPushBusy(false);
                        }
                      }}
                    >
                      Disable Push
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Monthly Height Check-In</h3>
                <p className="card-subtitle">
                  Automatically prompts once per calendar month from your last recorded height
                </p>
              </div>
              {reminderSettings?.heightPromptDue ? (
                <span className="badge badge-cyan">Due Now</span>
              ) : (
                <span className="badge badge-emerald">Scheduled</span>
              )}
            </div>

            <div className="form-stack" style={{ gap: 10 }}>
              <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                <div>
                  Last height entry:{' '}
                  <span className="mono" style={{ color: 'var(--text-primary)' }}>
                    {reminderSettings?.lastHeightDate ?? 'None yet'}
                  </span>
                </div>
                <div>
                  Next monthly prompt:{' '}
                  <span className="mono" style={{ color: 'var(--text-primary)' }}>
                    {reminderSettings?.nextHeightDueDate ?? 'Immediate'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onNavigateMeasurements}
                >
                  Record Height Now
                </button>
                {reminderSettings?.heightPromptDue && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onSnooze({ action: 'snooze', minutes: 240, target: 'height' })}
                  >
                    Snooze Height Prompt 4h
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* In-App Notifications Log */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">In-App Notifications</h3>
            <p className="card-subtitle">Active weigh-in and monthly height reminders</p>
          </div>
          {notifications.some((n) => !n.isRead) && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onMarkAllRead}>
              Mark All Read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>
            No active notifications right now.
          </div>
        ) : (
          <div className="form-stack" style={{ gap: 10 }}>
            {notifications.map((notif) => (
              <div key={notif.id} className={`notif-item ${!notif.isRead ? 'unread' : ''}`}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ fontWeight: 700 }}>{notif.title}</div>
                  <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {new Date(notif.createdAt).toLocaleString()}
                  </span>
                </div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  {notif.body}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={onNavigateMeasurements}
                  >
                    Open Measurements
                  </button>
                  {!notif.isRead && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onMarkRead(notif.id)}
                    >
                      Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onDismissNotification(notif.id)}
                  >
                    <Trash2 size={14} /> Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
