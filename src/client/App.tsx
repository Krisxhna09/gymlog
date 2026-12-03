import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Ruler,
  Settings,
  X,
} from 'lucide-react';
import type {
  BootstrapPayload,
  NotificationItem,
  ReminderSettings,
  UnitSystem,
} from '../shared/types.ts';
import { api, ApiError, onRateLimit, setCsrfToken } from './api/client.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DashboardView, type NavTab } from './components/DashboardView.tsx';
import { WorkoutLogView } from './components/WorkoutLogView.tsx';
import { MeasurementsView } from './components/MeasurementsView.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { AccountView } from './components/AccountView.tsx';

function computeNextReminderSyncDelayMs(rs: ReminderSettings): number | null {
  const nowMs = Date.now();
  const candidates: number[] = [];

  if (rs.snoozedUntil) {
    const snoozeMs = Date.parse(rs.snoozedUntil) - nowMs;
    if (snoozeMs > 0) candidates.push(snoozeMs + 2000);
  }
  if (rs.heightSnoozedUntil) {
    const hSnoozeMs = Date.parse(rs.heightSnoozedUntil) - nowMs;
    if (hSnoozeMs > 0) candidates.push(hSnoozeMs + 2000);
  }

  if (!rs.loggedWeightToday && rs.snoozedUntil === null) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: rs.timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(nowMs));
      const map = new Map(parts.filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
      const todayInTz = `${map.get('year')}-${map.get('month')}-${map.get('day')}`;
      let nowH = Number.parseInt(map.get('hour') ?? '0', 10);
      if (nowH === 24) nowH = 0;
      const nowM = Number.parseInt(map.get('minute') ?? '0', 10);

      const [remHStr, remMStr] = rs.reminderTime.split(':');
      const remTotalMin = Number.parseInt(remHStr ?? '9', 10) * 60 + Number.parseInt(remMStr ?? '0', 10);
      const nowTotalMin = nowH * 60 + nowM;

      if (nowTotalMin < remTotalMin) {
        candidates.push((remTotalMin - nowTotalMin) * 60_000 + 2000);
      } else if (rs.lastWeightNotifiedDate !== todayInTz) {
        candidates.push(5000);
      }
    } catch {
      // Ignore invalid timezone on client
    }
  }

  if (candidates.length === 0) return null;
  const earliest = Math.min(...candidates);
  return Math.max(5000, Math.min(earliest, 6 * 3600_000));
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: <LayoutDashboard size={18} /> },
  { id: 'workouts', label: 'Workout Log', shortLabel: 'Workouts', icon: <Dumbbell size={18} /> },
  {
    id: 'measurements',
    label: 'Measurements',
    shortLabel: 'Metrics',
    icon: <Ruler size={18} />,
  },
  { id: 'reminders', label: 'Reminders', shortLabel: 'Alerts', icon: <Bell size={18} /> },
  { id: 'account', label: 'Account', shortLabel: 'Account', icon: <Settings size={18} /> },
];

export const App: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<BootstrapPayload | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [notifOpen, setNotifOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [rateLimitWaitSec, setRateLimitWaitSec] = useState(0);
  const toastIdRef = useRef(1);
  const bellWrapRef = useRef<HTMLDivElement>(null);

  const pushToast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    onRateLimit((seconds) => {
      setRateLimitWaitSec(seconds);
      pushToast(`API rate limit reached. Ready again in ${seconds}s.`, 'error');
    });
  }, [pushToast]);

  useEffect(() => {
    if (rateLimitWaitSec <= 0) return;
    const timer = setInterval(() => {
      setRateLimitWaitSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitWaitSec]);

  useEffect(() => {
    let mounted = true;
    api
      .bootstrap()
      .then((payload) => {
        if (!mounted) return;
        setCsrfToken(payload.csrfToken);
        setState(payload);
      })
      .catch((err) => {
        if (!mounted) return;
        pushToast(err instanceof Error ? err.message : 'Failed to load Gymlog.', 'error');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [pushToast]);

  // Listen for Service Worker click navigation messages
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data && event.data.type === 'GYMLOG_NAVIGATE') {
        const target = String(event.data.path || '');
        if (target.includes('measurements')) setActiveTab('measurements');
        else if (target.includes('reminders')) setActiveTab('reminders');
        else setActiveTab('dashboard');
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  // Close notification popover on outside click
  useEffect(() => {
    if (!notifOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (bellWrapRef.current && !bellWrapRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [notifOpen]);

  // Schedule a single sync only when a reminder time or snooze expiry is actually approaching
  // so idle sessions send zero background requests against the 10 req/min API rate limit.
  useEffect(() => {
    if (!state?.authenticated || !state.reminderSettings?.enabled) return;
    const delayMs = computeNextReminderSyncDelayMs(state.reminderSettings);
    if (delayMs === null) return;

    const timer = setTimeout(() => {
      api
        .syncNotifications()
        .then((res) => {
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  reminderSettings: res.reminderSettings,
                  notifications: res.notifications,
                }
              : prev
          );
        })
        .catch(() => {
          // Silently ignore transient or rate-limited background sync
        });
    }, delayMs);

    return () => clearTimeout(timer);
  }, [state?.authenticated, state?.reminderSettings]);

  const unreadCount = useMemo(
    () => (state?.notifications ?? []).filter((n) => !n.isRead).length,
    [state?.notifications]
  );

  const handleActionError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        setState((prev) => (prev ? { ...prev, authenticated: false, user: null } : prev));
      }
      pushToast(err.message, 'error');
    } else if (err instanceof Error) {
      pushToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <div className="spinner" />
          <div className="mono">Loading Gymlog...</div>
        </div>
      </div>
    );
  }

  if (!state || !state.authenticated || !state.user) {
    return (
      <>
        <AuthScreen
          onSuccess={(payload) => {
            setCsrfToken(payload.csrfToken);
            setState(payload);
            setActiveTab('dashboard');
          }}
        />
        {toasts.length > 0 && (
          <div className="toast-stack" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className="toast">
                <span>{t.message}</span>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  const user = state.user;

  const pageTitle = NAV_ITEMS.find((i) => i.id === activeTab)?.label ?? 'Gymlog';

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div>
          <div className="brand-mark">
            <div className="brand-badge" aria-hidden="true">
              <Activity size={20} />
            </div>
            <div>
              <div className="brand-name">GYMLOG</div>
              <div className="brand-tag">Performance Lab</div>
            </div>
          </div>

          <nav className="nav-list">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <span className="nav-item-left">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'reminders' && unreadCount > 0 && (
                  <span className="badge badge-volt mono">{unreadCount}</span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="user-pill">
            <div style={{ minWidth: 0 }}>
              <div
                className="mono"
                style={{
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {user.userId}
              </div>
              <div className="field-hint">
                {user.unitSystem === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lbs / ft-in)'}
              </div>
            </div>
            <button
              type="button"
              className="btn-icon"
              aria-label="Sign out"
              onClick={async () => {
                try {
                  const res = await api.logout();
                  setCsrfToken(res.csrfToken);
                  setState((prev) =>
                    prev ? { ...prev, authenticated: false, user: null } : prev
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-column">
        <header className="topbar">
          <div className="topbar-mobile-brand">
            <div className="brand-badge" style={{ width: 34, height: 34 }} aria-hidden="true">
              <Activity size={18} />
            </div>
            <span className="brand-name" style={{ fontSize: '1.05rem' }}>
              GYMLOG
            </span>
          </div>

          <div className="topbar-title-wrap">
            <h1 className="topbar-title">{pageTitle}</h1>
            <div className="topbar-subtitle">
              Signed in as <span className="mono">{user.userId}</span> ·{' '}
              {user.unitSystem === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lbs / ft-in)'}
            </div>
          </div>

          <div className="topbar-actions">
            {rateLimitWaitSec > 0 && (
              <span className="badge badge-coral mono">
                Cooldown: {rateLimitWaitSec}s
              </span>
            )}

            <button
              type="button"
              className="badge badge-neutral mono"
              style={{ cursor: 'pointer' }}
              onClick={() => setActiveTab('account')}
              title="Change units in Account Settings"
            >
              {user.unitSystem === 'metric' ? 'KG / CM' : 'LBS / FT'}
            </button>

            <div ref={bellWrapRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn-icon"
                aria-label="Toggle notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((prev) => !prev)}
              >
                <Bell size={18} />
                {unreadCount > 0 && <span className="notif-badge mono">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="notif-popover" role="dialog" aria-label="Notifications">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 12,
                    }}
                  >
                    <strong style={{ fontFamily: 'var(--font-display)' }}>Notifications</strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          try {
                            const res = await api.markAllNotificationsRead();
                            setState((prev) =>
                              prev ? { ...prev, notifications: res.notifications } : prev
                            );
                          } catch (err) {
                            handleActionError(err);
                          }
                        }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  {state.notifications.length === 0 ? (
                    <div className="field-hint" style={{ padding: '12px 0' }}>
                      No active notifications.
                    </div>
                  ) : (
                    <div className="form-stack" style={{ gap: 8 }}>
                      {state.notifications.slice(0, 6).map((n: NotificationItem) => (
                        <div key={n.id} className={`notif-item ${!n.isRead ? 'unread' : ''}`}>
                          <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{n.title}</div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            {n.body}
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setNotifOpen(false);
                                setActiveTab('measurements');
                              }}
                            >
                              Log Now
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={async () => {
                                try {
                                  const res = await api.dismissNotification(n.id);
                                  setState((prev) =>
                                    prev ? { ...prev, notifications: res.notifications } : prev
                                  );
                                } catch (err) {
                                  handleActionError(err);
                                }
                              }}
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page-content">
          {activeTab === 'dashboard' && (
            <DashboardView
              unitSystem={user.unitSystem}
              workouts={state.workouts}
              weights={state.weights}
              heights={state.heights}
              reminderSettings={state.reminderSettings}
              notifications={state.notifications}
              onNavigate={setActiveTab}
              onQuickAddWeight={async (weightVal, dateStr) => {
                try {
                  const res = await api.addWeight({
                    recordedDate: dateStr,
                    weight: weightVal,
                    inputUnit: user.unitSystem,
                    note: '',
                  });
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          weights: [res.entry, ...prev.weights].sort((a, b) =>
                            b.recordedDate.localeCompare(a.recordedDate)
                          ),
                          reminderSettings: res.reminderSettings,
                          notifications: res.notifications,
                        }
                      : prev
                  );
                  pushToast('Body weight recorded.');
                } catch (err) {
                  handleActionError(err);
                  throw err;
                }
              }}
              onSnooze={async (minutes, target = 'all') => {
                try {
                  const res = await api.snoozeReminders({ action: 'snooze', minutes, target });
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          reminderSettings: res.reminderSettings,
                          notifications: res.notifications,
                        }
                      : prev
                  );
                  pushToast(`Reminders snoozed for ${minutes} minutes.`);
                } catch (err) {
                  handleActionError(err);
                }
              }}
            />
          )}

          {activeTab === 'workouts' && (
            <WorkoutLogView
              unitSystem={user.unitSystem}
              workouts={state.workouts}
              onCreateWorkout={async (payload) => {
                try {
                  const res = await api.createWorkout(payload);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          workouts: [res.workout, ...prev.workouts].sort((a, b) =>
                            b.workoutDate.localeCompare(a.workoutDate) || b.id - a.id
                          ),
                        }
                      : prev
                  );
                  pushToast('Workout logged.');
                } catch (err) {
                  handleActionError(err);
                  throw err;
                }
              }}
              onUpdateWorkout={async (id, payload) => {
                try {
                  const res = await api.updateWorkout(id, payload);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          workouts: prev.workouts
                            .map((w) => (w.id === id ? res.workout : w))
                            .sort((a, b) =>
                              b.workoutDate.localeCompare(a.workoutDate) || b.id - a.id
                            ),
                        }
                      : prev
                  );
                  pushToast('Workout updated.');
                } catch (err) {
                  handleActionError(err);
                  throw err;
                }
              }}
              onDeleteWorkout={async (id) => {
                try {
                  await api.deleteWorkout(id);
                  setState((prev) =>
                    prev ? { ...prev, workouts: prev.workouts.filter((w) => w.id !== id) } : prev
                  );
                  pushToast('Workout deleted.');
                } catch (err) {
                  handleActionError(err);
                }
              }}
            />
          )}

          {activeTab === 'measurements' && (
            <MeasurementsView
              unitSystem={user.unitSystem}
              weights={state.weights}
              heights={state.heights}
              workouts={state.workouts}
              reminderSettings={state.reminderSettings}
              onAddWeight={async (payload) => {
                try {
                  const res = await api.addWeight(payload);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          weights: [res.entry, ...prev.weights].sort((a, b) =>
                            b.recordedDate.localeCompare(a.recordedDate)
                          ),
                          reminderSettings: res.reminderSettings,
                          notifications: res.notifications,
                        }
                      : prev
                  );
                  pushToast('Body weight recorded.');
                } catch (err) {
                  handleActionError(err);
                  throw err;
                }
              }}
              onDeleteWeight={async (id) => {
                try {
                  const res = await api.deleteWeight(id);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          weights: prev.weights.filter((w) => w.id !== id),
                          reminderSettings: res.reminderSettings,
                        }
                      : prev
                  );
                  pushToast('Weight entry deleted.');
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onAddHeight={async (payload) => {
                try {
                  const res = await api.addHeight(payload);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          heights: [res.entry, ...prev.heights].sort((a, b) =>
                            b.recordedDate.localeCompare(a.recordedDate)
                          ),
                          reminderSettings: res.reminderSettings,
                          notifications: res.notifications,
                        }
                      : prev
                  );
                  pushToast('Height recorded.');
                } catch (err) {
                  handleActionError(err);
                  throw err;
                }
              }}
              onDeleteHeight={async (id) => {
                try {
                  const res = await api.deleteHeight(id);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          heights: prev.heights.filter((h) => h.id !== id),
                          reminderSettings: res.reminderSettings,
                        }
                      : prev
                  );
                  pushToast('Height entry deleted.');
                } catch (err) {
                  handleActionError(err);
                }
              }}
            />
          )}

          {activeTab === 'reminders' && (
            <RemindersView
              reminderSettings={state.reminderSettings}
              notifications={state.notifications}
              pushConfigured={state.pushConfigured}
              vapidPublicKey={state.vapidPublicKey}
              pushSubscriptionCount={state.pushSubscriptionCount}
              onUpdateSettings={async (payload) => {
                try {
                  const res = await api.updateReminderSettings(payload);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          reminderSettings: res.reminderSettings,
                          notifications: res.notifications,
                        }
                      : prev
                  );
                  pushToast('Reminder settings saved.');
                } catch (err) {
                  handleActionError(err);
                  throw err;
                }
              }}
              onSnooze={async (payload) => {
                try {
                  const res = await api.snoozeReminders(payload);
                  setState((prev) =>
                    prev
                      ? {
                          ...prev,
                          reminderSettings: res.reminderSettings,
                          notifications: res.notifications,
                        }
                      : prev
                  );
                  pushToast(
                    payload.action === 'resume' ? 'Reminders resumed.' : 'Reminders snoozed.'
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onEnablePush={async () => {
                try {
                  if (!state.pushConfigured || !state.vapidPublicKey) {
                    pushToast('Server VAPID keys are not configured.', 'error');
                    return;
                  }
                  const permission = await Notification.requestPermission();
                  if (permission !== 'granted') {
                    pushToast('Notification permission was not granted.', 'error');
                    return;
                  }
                  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
                  await navigator.serviceWorker.ready;
                  const sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(state.vapidPublicKey),
                  });
                  const res = await api.subscribePush(sub.toJSON());
                  setState((prev) =>
                    prev ? { ...prev, pushSubscriptionCount: res.pushSubscriptionCount } : prev
                  );
                  pushToast('Push notifications enabled for this browser.');
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onDisablePush={async () => {
                try {
                  let endpoint: string | undefined;
                  if ('serviceWorker' in navigator) {
                    const reg = await navigator.serviceWorker.getRegistration();
                    const sub = await reg?.pushManager.getSubscription();
                    if (sub) {
                      endpoint = sub.endpoint;
                      await sub.unsubscribe();
                    }
                  }
                  const res = await api.unsubscribePush(endpoint);
                  setState((prev) =>
                    prev ? { ...prev, pushSubscriptionCount: res.pushSubscriptionCount } : prev
                  );
                  pushToast('Push notifications disabled.');
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onTestPush={async () => {
                try {
                  const res = await api.testPush();
                  pushToast(
                    res.sentCount > 0
                      ? `Test push delivered to ${res.sentCount} subscription(s).`
                      : 'No active push endpoints responded.',
                    res.sentCount > 0 ? 'info' : 'error'
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onMarkRead={async (id) => {
                try {
                  const res = await api.markNotificationRead(id);
                  setState((prev) =>
                    prev ? { ...prev, notifications: res.notifications } : prev
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onDismissNotification={async (id) => {
                try {
                  const res = await api.dismissNotification(id);
                  setState((prev) =>
                    prev ? { ...prev, notifications: res.notifications } : prev
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onMarkAllRead={async () => {
                try {
                  const res = await api.markAllNotificationsRead();
                  setState((prev) =>
                    prev ? { ...prev, notifications: res.notifications } : prev
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onNavigateMeasurements={() => setActiveTab('measurements')}
            />
          )}

          {activeTab === 'account' && (
            <AccountView
              user={user}
              onUpdateUnits={async (unitSystem: UnitSystem) => {
                try {
                  const res = await api.updateUnits(unitSystem);
                  setState((prev) => (prev ? { ...prev, user: res.user } : prev));
                  pushToast(
                    `Switched to ${unitSystem === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lbs / ft-in)'}.`
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onChangePassword={async (currentPassword, newPassword) => {
                const res = await api.changePassword({ currentPassword, newPassword });
                setCsrfToken(res.csrfToken);
                pushToast('Password updated and other sessions signed out.');
              }}
              onRevokeOtherSessions={async () => {
                try {
                  await api.revokeOtherSessions();
                  pushToast('All other sessions have been signed out.');
                } catch (err) {
                  handleActionError(err);
                }
              }}
              onLogout={async () => {
                try {
                  const res = await api.logout();
                  setCsrfToken(res.csrfToken);
                  setState((prev) =>
                    prev ? { ...prev, authenticated: false, user: null } : prev
                  );
                } catch (err) {
                  handleActionError(err);
                }
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Dock */}
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-dock-btn ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="toast"
              style={
                t.tone === 'error'
                  ? { borderColor: 'rgba(251, 113, 133, 0.45)', color: '#fecdd3' }
                  : undefined
              }
            >
              <span>{t.message}</span>
              <button
                type="button"
                className="btn-icon"
                style={{ padding: 4, border: 0, background: 'transparent' }}
                aria-label="Dismiss message"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
