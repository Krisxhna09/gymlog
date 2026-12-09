import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Dumbbell, Plus, TrendingUp } from 'lucide-react';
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
import { ScaleBeam, beamScaleFor, type BeamRow } from './ScaleBeam.tsx';
import { useScrollReveal } from './useScrollReveal.ts';

/** Home plays its entrance once per visit; coming back to the tab shows it at rest. */
let homeEntranceShown = false;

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

const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

function shortDate(ymd: string): string {
  return parseYmd(ymd).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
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
  const rootRef = useRef<HTMLDivElement>(null);
  const [restOnScreen] = useState(() => homeEntranceShown);

  useScrollReveal(rootRef, restOnScreen);
  useEffect(() => {
    homeEntranceShown = true;
  }, []);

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

  // Last 14 days of weigh-ins; days without one are shown as tagged gaps.
  const days = useMemo(() => {
    const weightByDate = new Map<string, number>();
    for (const w of weights) {
      if (!weightByDate.has(w.recordedDate)) weightByDate.set(w.recordedDate, w.weightKg);
    }
    const trainedDates = new Set(workouts.map((w) => w.workoutDate));
    const out: { ymd: string; dow: string; day: number; kg: number | null; trained: boolean }[] = [];
    for (let i = 13; i >= 0; i--) {
      const ymd = getLocalDateDaysAgo(i);
      const d = parseYmd(ymd);
      out.push({
        ymd,
        dow: DOW[d.getDay()] ?? '',
        day: d.getDate(),
        kg: weightByDate.get(ymd) ?? null,
        trained: trainedDates.has(ymd),
      });
    }
    return out;
  }, [weights, workouts]);

  const daysLogged = days.filter((d) => d.kg !== null).length;

  const beamRows: BeamRow[] = useMemo(() => {
    const bodyVal = stats.latestWeight ? kgToDisplayWeight(stats.latestWeight.weightKg, unitSystem) : null;
    const bodyScale =
      unitSystem === 'imperial'
        ? { max: 400, step: 20, labelEvery: 100 }
        : { max: 200, step: 10, labelEvery: 50 };
    const top = stats.topPrs[0] ?? null;
    const barVal = top ? kgToDisplayWeight(top[1].maxKg, unitSystem) : null;
    const barScale = beamScaleFor(barVal ?? 0, unitSystem === 'imperial' ? 300 : 150);

    return [
      {
        id: 'body',
        label: 'Body weight',
        sublabel: stats.latestWeight
          ? `Weighed ${stats.latestWeight.recordedDate === todayStr ? 'today' : shortDate(stats.latestWeight.recordedDate)}`
          : 'No weigh-in yet',
        value: bodyVal,
        ...bodyScale,
        unit,
      },
      {
        id: 'bar',
        label: 'Top lift',
        sublabel: top ? top[0] : 'Log a weighted set',
        value: barVal,
        ...barScale,
        unit,
      },
    ];
  }, [stats.latestWeight, stats.topPrs, unitSystem, unit, todayStr]);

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

  const loggedToday = reminderSettings?.loggedWeightToday ?? days[days.length - 1]?.kg != null;

  const reminderMeta = !reminderSettings?.enabled
    ? 'Reminders are off'
    : snoozedActive
      ? `Snoozed until ${new Date(reminderSettings!.snoozedUntil!).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : reminderSettings.loggedWeightToday
        ? 'Today’s weigh-in is logged'
        : `Due today · ${reminderSettings.timezone}`;

  return (
    <div className="form-stack" style={{ gap: 20 }} ref={rootRef}>
      {(unreadWeightNotif || showHeightPromptBanner) && (
        <div className="form-stack" style={{ gap: 10 }}>
          {unreadWeightNotif && (
            <div className="alert alert-volt" role="status" data-reveal="">
              <div>
                <div style={{ fontWeight: 700 }}>{unreadWeightNotif.title}</div>
                <div style={{ fontSize: '0.86rem', color: 'var(--ink-2)' }}>{unreadWeightNotif.body}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => document.getElementById('quick-weight-input')?.focus()}
                >
                  Log weight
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
            <div className="alert alert-cyan" role="status" data-reveal="">
              <div>
                <div style={{ fontWeight: 700 }}>Monthly height check is due</div>
                <div style={{ fontSize: '0.86rem' }}>
                  {reminderSettings?.lastHeightDate
                    ? `Your last height entry was ${reminderSettings.lastHeightDate}. Record this month’s check.`
                    : 'No height logged yet. Add a baseline so Gymlog can work out your BMI.'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('measurements')}
                >
                  Record height
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onSnooze(60, 'height')}
                >
                  Snooze 1h
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Today's reading: body and bar on one beam */}
      <section
        className="reading-plate"
        aria-labelledby="reading-heading"
        data-reveal=""
      >
        <div className="reading-head">
          <h2 id="reading-heading">Today’s reading</h2>
          <span className="reading-head-meta">
            {parseYmd(todayStr).toLocaleDateString(undefined, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </span>
        </div>

        <div className="reading-beam">
          <ScaleBeam
            rows={beamRows}
            pointerState={loggedToday ? 'balanced' : 'open'}
            pointerLabel={loggedToday ? 'Logged today' : 'Weigh-in due'}
            ariaLabel="Latest body weight and heaviest lift"
            animate
          />
        </div>

        <div className="reading-foot">
          <div>
            <div className="foot-label">
              <span>Weigh-ins, last 14 days</span>
              <span>
                {daysLogged} of 14 logged
              </span>
            </div>
            <div className="day-strip">
              {days.map((d) => {
                const isToday = d.ymd === todayStr;
                const label = `${parseYmd(d.ymd).toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                })}: ${
                  d.kg !== null ? formatWeight(d.kg, unitSystem) : 'no weigh-in'
                }${d.trained ? ', trained' : ''}`;
                return (
                  <div
                    key={d.ymd}
                    className={`day-cell ${d.kg === null ? 'gap' : ''} ${d.trained ? 'trained' : ''} ${
                      isToday ? 'today' : ''
                    }`}
                    title={label}
                    aria-label={label}
                    role="img"
                  >
                    <span className="day-cell-dow">
                      {d.dow} {d.day}
                    </span>
                    <span className="day-cell-val">
                      {d.kg !== null ? kgToDisplayWeight(d.kg, unitSystem).toFixed(1) : '—'}
                    </span>
                    <span className="day-cell-train" aria-hidden="true" />
                  </div>
                );
              })}
            </div>
            <div className="day-legend" aria-hidden="true">
              <span>
                <i className="legend-swatch" /> Weighed in ({unit})
              </span>
              <span>
                <i className="legend-swatch gap" /> Missed
              </span>
              <span>
                <i className="legend-swatch trained" /> Trained
              </span>
              <span>
                <i className="legend-swatch today" /> Today
              </span>
            </div>
          </div>

          <form onSubmit={handleQuickWeightSubmit}>
            <div className="foot-label">
              <label htmlFor="quick-weight-input" style={{ cursor: 'pointer' }}>
                Weigh in
              </label>
              {loggedToday ? (
                <span className="badge badge-emerald">Logged today</span>
              ) : (
                <span className="badge badge-amber">Not logged yet</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="input-with-btn" style={{ flex: 1 }}>
                <input
                  id="quick-weight-input"
                  className="input mono"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={unitSystem === 'imperial' ? '45' : '20'}
                  max={unitSystem === 'imperial' ? '1100' : '500'}
                  placeholder={unitSystem === 'imperial' ? '176.4' : '80.0'}
                  value={quickWeight}
                  onChange={(e) => setQuickWeight(e.target.value)}
                  required
                />
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-3)',
                    fontSize: '0.86rem',
                  }}
                >
                  {unit}
                </span>
              </div>
              <button type="submit" className="btn btn-primary" disabled={savingWeight || !quickWeight}>
                <Plus size={16} aria-hidden="true" />
                {savingWeight ? 'Saving…' : 'Save'}
              </button>
            </div>
            <div className="shortcut-row" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('workouts')}>
                <Dumbbell size={14} aria-hidden="true" /> Log workout
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('measurements')}>
                <TrendingUp size={14} aria-hidden="true" /> Progress
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('reminders')}>
                <Clock size={14} aria-hidden="true" /> Reminders
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Readings strip */}
      <section className="readings-strip" aria-label="Key readings" data-reveal="">
        <div className="reading-cell">
          <div className="reading-cell-label">7-day volume</div>
          <div className="reading-cell-value">
            {stats.weekVolume.toLocaleString()}
            <small>{unit}</small>
          </div>
          <div className="reading-cell-meta">
            {stats.weekDays} training {stats.weekDays === 1 ? 'day' : 'days'} · {stats.weekSets} sets
          </div>
        </div>

        <div className="reading-cell">
          <div className="reading-cell-label">Weight trend</div>
          <div className="reading-cell-value">
            {stats.weightDeltaDisplay !== null
              ? `${stats.weightDeltaDisplay > 0 ? '+' : stats.weightDeltaDisplay < 0 ? '−' : ''}${Math.abs(
                  stats.weightDeltaDisplay
                ).toFixed(1)}`
              : '—'}
            {stats.weightDeltaDisplay !== null && <small>{unit}</small>}
          </div>
          <div className="reading-cell-meta">
            {stats.weightDeltaDisplay !== null
              ? `Across your last ${Math.min(weights.length, 8)} weigh‑ins`
              : 'Needs two weigh‑ins'}
          </div>
        </div>

        <div className="reading-cell">
          <div className="reading-cell-label">BMI</div>
          <div className="reading-cell-value">{stats.bmi !== null ? stats.bmi.toFixed(1) : '—'}</div>
          <div className="reading-cell-meta">
            {stats.latestHeight
              ? `${formatHeight(stats.latestHeight.heightCm, unitSystem)} · next check ${
                  reminderSettings?.nextHeightDueDate
                    ? shortDate(reminderSettings.nextHeightDueDate)
                    : 'monthly'
                }`
              : 'Add your height to see BMI'}
          </div>
        </div>

        <div className="reading-cell">
          <div className="reading-cell-label">Weigh-in reminder</div>
          <div className="reading-cell-value">
            {reminderSettings?.enabled ? reminderSettings.reminderTime : 'Off'}
          </div>
          <div className="reading-cell-meta">{reminderMeta}</div>
        </div>
      </section>

      <section className="grid-asymmetric">
        <InteractiveLineChart
          title="Body weight"
          subtitle={`Last ${Math.min(weights.length, 30)} weigh‑ins, in ${unit}`}
          points={weightChartPoints}
          unitLabel={unit}
          accentColor="var(--ink)"
          gradientId="dash-weight-grad"
          emptyMessage="Log your first weigh-in to start the trend line."
          reveal
        />

        <div className="card" data-reveal="">
          <div className="card-header">
            <div>
              <h3 className="card-title">Best lifts</h3>
              <p className="card-subtitle">Heaviest set per exercise, with estimated 1RM</p>
            </div>
          </div>

          {stats.topPrs.length === 0 ? (
            <div style={{ color: 'var(--ink-3)', padding: '18px 0' }}>
              Your best lifts appear here once you log weighted sets.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Exercise</th>
                    <th style={{ textAlign: 'right' }}>Best</th>
                    <th style={{ textAlign: 'right' }}>Est. 1RM</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topPrs.map(([exercise, pr]) => (
                    <tr key={exercise}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{exercise}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>{shortDate(pr.date)}</div>
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {formatWeight(pr.maxKg, unitSystem)}
                      </td>
                      <td className="mono" style={{ textAlign: 'right', color: 'var(--ink-3)' }}>
                        {formatWeight(pr.est1RmKg, unitSystem)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="card" aria-labelledby="recent-heading" data-reveal="">
        <div className="card-header">
          <div>
            <h3 className="card-title" id="recent-heading">
              Recent sets
            </h3>
            <p className="card-subtitle">Newest first</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('workouts')}>
            Open workout log
          </button>
        </div>

        {workouts.length === 0 ? (
          <div style={{ color: 'var(--ink-3)', padding: '18px 0', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>No sets logged yet.</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('workouts')}>
              <Dumbbell size={14} aria-hidden="true" /> Log your first workout
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Exercise</th>
                  <th style={{ textAlign: 'right' }}>Sets × reps</th>
                  <th style={{ textAlign: 'right' }}>Load</th>
                  <th className="hide-xs" style={{ textAlign: 'right' }}>
                    Volume
                  </th>
                </tr>
              </thead>
              <tbody>
                {workouts.slice(0, 6).map((w, idx) => (
                  <tr key={w.id} className={`ink-${idx}`}>
                    <td style={{ whiteSpace: 'nowrap' }}>{shortDate(w.workoutDate)}</td>
                    <td className="col-name" style={{ fontWeight: 600 }}>
                      {w.exercise}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {w.sets} × {w.reps}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {formatWeight(w.weightKg, unitSystem)}
                    </td>
                    <td className="mono hide-xs" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {Math.round(w.sets * w.reps * kgToDisplayWeight(w.weightKg, unitSystem)).toLocaleString()} {unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
