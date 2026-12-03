import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Clock,
  Dumbbell,
  Plus,
  Ruler,
  Scale,
  TrendingUp,
} from 'lucide-react';
import type {
  HeightEntry,
  NotificationItem,
  ReminderSettings,
  UnitSystem,
  WeightEntry,
  WorkoutEntry,
} from '../../shared/types.ts';
import {
  calculateBmi,
  formatHeight,
  formatLocalDateYmd,
  formatWeight,
  getLocalDateDaysAgo,
  kgToDisplayWeight,
  weightUnitLabel,
} from '../../shared/units.ts';
import { InteractiveLineChart, buildWeightChartPoints } from './ProgressCharts.tsx';

export type NavTab = 'dashboard' | 'workouts' | 'measurements' | 'reminders' | 'account';

interface DashboardViewProps {
  unitSystem: UnitSystem;
  workouts: WorkoutEntry[];
  weights: WeightEntry[];
  heights: HeightEntry[];
  reminderSettings: ReminderSettings | null;
  notifications: NotificationItem[];
  onNavigate: (tab: NavTab) => void;
  onQuickAddWeight: (weight: number, date: string) => Promise<void>;
  onSnooze: (minutes: number, target?: 'all' | 'weight' | 'height') => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  unitSystem,
  workouts,
  weights,
  heights,
  reminderSettings,
  notifications,
  onNavigate,
  onQuickAddWeight,
  onSnooze,
}) => {
  const [quickWeight, setQuickWeight] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  const unit = weightUnitLabel(unitSystem);
  const todayStr = formatLocalDateYmd();

  const stats = useMemo(() => {
    const cutoffStr = getLocalDateDaysAgo(7);

    let weekVolume = 0;
    let weekSets = 0;
    const distinctDates7d = new Set<string>();
    const prByExercise = new Map<string, { maxKg: number; est1RmKg: number; date: string }>();

    for (const w of workouts) {
      if (w.workoutDate >= cutoffStr) {
        const vol = w.sets * w.reps * kgToDisplayWeight(w.weightKg, unitSystem);
        weekVolume += vol;
        weekSets += w.sets;
        distinctDates7d.add(w.workoutDate);
      }
      const est1RmKg = w.reps === 1 ? w.weightKg : w.weightKg * (1 + w.reps / 30);
      const prev = prByExercise.get(w.exercise);
      if (!prev || w.weightKg > prev.maxKg) {
        prByExercise.set(w.exercise, {
          maxKg: w.weightKg,
          est1RmKg,
          date: w.workoutDate,
        });
      }
    }

    const latestWeight = weights[0] ?? null;
    const oldestRecentWeight = weights.length > 1 ? weights[Math.min(weights.length - 1, 7)]! : null;
    const weightDeltaDisplay =
      latestWeight && oldestRecentWeight
        ? kgToDisplayWeight(latestWeight.weightKg, unitSystem) -
          kgToDisplayWeight(oldestRecentWeight.weightKg, unitSystem)
        : null;

    const latestHeight = heights[0] ?? null;
    const bmi =
      latestWeight && latestHeight
        ? calculateBmi(latestWeight.weightKg, latestHeight.heightCm)
        : null;

    const topPrs = Array.from(prByExercise.entries())
      .sort((a, b) => b[1].maxKg - a[1].maxKg)
      .slice(0, 4);

    return {
      weekVolume: Math.round(weekVolume),
      weekSets,
      weekDays: distinctDates7d.size,
      latestWeight,
      weightDeltaDisplay,
      latestHeight,
      bmi,
      topPrs,
    };
  }, [workouts, weights, heights, unitSystem]);

  const weightChartPoints = useMemo(
    () => buildWeightChartPoints(weights.slice(0, 30), unitSystem),
    [weights, unitSystem]
  );

  const unreadWeightNotif = notifications.find((n) => n.type === 'weight_reminder' && !n.isRead);
  const unreadHeightNotif = notifications.find(
    (n) => n.type === 'height_monthly_prompt' && !n.isRead
  );

  const handleQuickWeightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(quickWeight);
    if (!Number.isFinite(num) || num <= 0) return;
    setSavingWeight(true);
    try {
      await onQuickAddWeight(num, todayStr);
      setQuickWeight('');
    } catch {
      // Toast error handled by parent
    } finally {
      setSavingWeight(false);
    }
  };

  const snoozedActive = Boolean(
    reminderSettings?.snoozedUntil && Date.parse(reminderSettings.snoozedUntil) > Date.now()
  );
  const heightSnoozedActive =
    snoozedActive ||
    Boolean(
      reminderSettings?.heightSnoozedUntil &&
        Date.parse(reminderSettings.heightSnoozedUntil) > Date.now()
    );
  const showHeightPromptBanner = Boolean(
    unreadHeightNotif ||
      (reminderSettings?.heightPromptDue && reminderSettings.enabled && !heightSnoozedActive)
  );

  return (
    <div className="form-stack" style={{ gap: 20 }}>
      {/* Actionable Reminder Prompts */}
      {(unreadWeightNotif || showHeightPromptBanner) && (
        <div className="form-stack" style={{ gap: 10 }}>
          {unreadWeightNotif && (
            <div className="alert alert-volt" role="status">
              <div>
                <div style={{ fontWeight: 700 }}>{unreadWeightNotif.title}</div>
                <div style={{ fontSize: '0.86rem', opacity: 0.92 }}>{unreadWeightNotif.body}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('measurements')}
                >
                  Log Weight
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSnooze(60, 'weight')}
                >
                  Snooze 1h
                </button>
              </div>
            </div>
          )}

          {showHeightPromptBanner && (
            <div className="alert alert-cyan" role="status">
              <div>
                <div style={{ fontWeight: 700 }}>Monthly Height Check-In Due</div>
                <div style={{ fontSize: '0.86rem', opacity: 0.92 }}>
                  {reminderSettings?.lastHeightDate
                    ? `Last height entry was on ${reminderSettings.lastHeightDate}. Record this month's height check.`
                    : 'No height logged yet. Record your baseline height to compute BMI and complete your profile.'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('measurements')}
                >
                  Record Height
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onSnooze(60, 'height')}
                >
                  Snooze 1h
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bento KPI Row */}
      <section className="kpi-grid" aria-label="Key metrics overview">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>7-Day Volume</span>
            <Dumbbell size={15} style={{ color: 'var(--accent-volt)' }} />
          </div>
          <div className="kpi-value mono">
            {stats.weekVolume.toLocaleString()} <span style={{ fontSize: '0.95rem' }}>{unit}</span>
          </div>
          <div className="kpi-meta">
            {stats.weekDays} training {stats.weekDays === 1 ? 'day' : 'days'} · {stats.weekSets} sets
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Latest Body Weight</span>
            <Scale size={15} style={{ color: 'var(--accent-cyan)' }} />
          </div>
          <div className="kpi-value mono">
            {stats.latestWeight ? formatWeight(stats.latestWeight.weightKg, unitSystem) : '—'}
          </div>
          <div className="kpi-meta">
            {stats.weightDeltaDisplay !== null
              ? `${stats.weightDeltaDisplay > 0 ? '+' : ''}${stats.weightDeltaDisplay.toFixed(1)} ${unit} recent trend`
              : stats.latestWeight
                ? `Logged ${stats.latestWeight.recordedDate}`
                : 'No weight logged yet'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Height &amp; BMI</span>
            <Ruler size={15} style={{ color: 'var(--accent-emerald)' }} />
          </div>
          <div className="kpi-value mono">
            {stats.latestHeight ? formatHeight(stats.latestHeight.heightCm, unitSystem) : '—'}
          </div>
          <div className="kpi-meta">
            {stats.bmi !== null
              ? `BMI ${stats.bmi.toFixed(1)} · Next check ${reminderSettings?.nextHeightDueDate ?? 'Monthly'}`
              : 'Record height & weight to view BMI'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Weigh-In Reminder</span>
            {reminderSettings?.enabled ? (
              <Bell size={15} style={{ color: 'var(--accent-volt)' }} />
            ) : (
              <BellOff size={15} style={{ color: 'var(--text-muted)' }} />
            )}
          </div>
          <div className="kpi-value mono">
            {reminderSettings?.enabled ? reminderSettings.reminderTime : 'Paused'}
          </div>
          <div className="kpi-meta">
            {!reminderSettings?.enabled
              ? 'Reminders disabled'
              : snoozedActive
                ? `Snoozed until ${new Date(reminderSettings!.snoozedUntil!).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : reminderSettings.loggedWeightToday
                  ? 'Today’s weigh-in logged'
                  : `Pending · ${reminderSettings.timezone}`}
          </div>
        </div>
      </section>

      {/* Asymmetric Chart + Quick Log */}
      <section className="grid-asymmetric">
        <InteractiveLineChart
          title="Body Weight Trend"
          subtitle={`Recent entries displayed in ${unit}`}
          points={weightChartPoints}
          unitLabel={unit}
          accentColor="#38BDF8"
          gradientId="dash-weight-grad"
          emptyMessage="Log at least one body weight measurement to visualize your progress curve."
        />

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div className="card-header" style={{ marginBottom: 12 }}>
              <div>
                <h3 className="card-title">Quick Check-In</h3>
                <p className="card-subtitle">Fast weigh-in or launch workout logger</p>
              </div>
              {reminderSettings?.loggedWeightToday ? (
                <span className="badge badge-emerald">Logged Today</span>
              ) : (
                <span className="badge badge-amber">Weigh-In Open</span>
              )}
            </div>

            <form className="form-stack" onSubmit={handleQuickWeightSubmit}>
              <div className="field">
                <label htmlFor="quick-weight-input">Today’s Body Weight ({unit})</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="quick-weight-input"
                    className="input mono"
                    type="number"
                    step="0.1"
                    min={unitSystem === 'imperial' ? '45' : '20'}
                    max={unitSystem === 'imperial' ? '1100' : '500'}
                    placeholder={unitSystem === 'imperial' ? 'e.g. 176.4' : 'e.g. 80.0'}
                    value={quickWeight}
                    onChange={(e) => setQuickWeight(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={savingWeight || !quickWeight}
                  >
                    <Plus size={16} />
                    {savingWeight ? 'Saving' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Shortcuts
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('workouts')}
              >
                <Dumbbell size={14} /> Log Workout
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('measurements')}
              >
                <TrendingUp size={14} /> Progress Charts
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('reminders')}
              >
                <Clock size={14} /> Reminder Controls
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Workouts & Personal Records */}
      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recent Workouts</h3>
              <p className="card-subtitle">Latest logged exercises</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('workouts')}
            >
              View All
            </button>
          </div>

          {workouts.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: '18px 0' }}>
              No workouts logged yet. Head to Workout Log to record your first session.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Exercise</th>
                    <th>Sets × Reps</th>
                    <th>Load</th>
                  </tr>
                </thead>
                <tbody>
                  {workouts.slice(0, 6).map((w) => (
                    <tr key={w.id}>
                      <td className="mono" style={{ color: 'var(--text-muted)' }}>
                        {w.workoutDate}
                      </td>
                      <td style={{ fontWeight: 600 }}>{w.exercise}</td>
                      <td className="mono">
                        {w.sets} × {w.reps}
                      </td>
                      <td className="mono" style={{ color: 'var(--accent-volt)' }}>
                        {formatWeight(w.weightKg, unitSystem)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Top Lifts &amp; Est. 1RM</h3>
              <p className="card-subtitle">Heaviest logged sets across exercises</p>
            </div>
          </div>

          {stats.topPrs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: '18px 0' }}>
              Personal records will appear automatically as you log weighted movements.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Exercise</th>
                    <th>Best Load</th>
                    <th>Est. 1RM</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topPrs.map(([exercise, pr]) => (
                    <tr key={exercise}>
                      <td style={{ fontWeight: 600 }}>{exercise}</td>
                      <td className="mono" style={{ color: 'var(--accent-volt)' }}>
                        {formatWeight(pr.maxKg, unitSystem)}
                      </td>
                      <td className="mono">{formatWeight(pr.est1RmKg, unitSystem)}</td>
                      <td className="mono" style={{ color: 'var(--text-muted)' }}>
                        {pr.date}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
