import React, { useMemo, useState } from 'react';
import { Calendar, Plus, Ruler, Scale, Trash2 } from 'lucide-react';
import type {
  HeightEntry,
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
import {
  InteractiveLineChart,
  buildVolumeChartPoints,
  buildWeightChartPoints,
} from './ProgressCharts.tsx';

interface MeasurementsViewProps {
  unitSystem: UnitSystem;
  weights: WeightEntry[];
  heights: HeightEntry[];
  workouts: WorkoutEntry[];
  reminderSettings: ReminderSettings | null;
  onAddWeight: (payload: {
    recordedDate: string;
    weight: number;
    inputUnit: UnitSystem;
    note: string;
  }) => Promise<void>;
  onDeleteWeight: (id: number) => Promise<void>;
  onAddHeight: (payload: {
    recordedDate: string;
    heightCm?: number;
    feet?: number;
    inches?: number;
    inputUnit: UnitSystem;
    note: string;
  }) => Promise<void>;
  onDeleteHeight: (id: number) => Promise<void>;
}

export const MeasurementsView: React.FC<MeasurementsViewProps> = ({
  unitSystem,
  weights,
  heights,
  workouts,
  reminderSettings,
  onAddWeight,
  onDeleteWeight,
  onAddHeight,
  onDeleteHeight,
}) => {
  const unit = weightUnitLabel(unitSystem);

  const [weightDate, setWeightDate] = useState(formatLocalDateYmd());
  const [weightValue, setWeightValue] = useState('');
  const [weightNote, setWeightNote] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  const [heightDate, setHeightDate] = useState(formatLocalDateYmd());
  const [heightCmInput, setHeightCmInput] = useState('');
  const [heightFeet, setHeightFeet] = useState('5');
  const [heightInches, setHeightInches] = useState('9');
  const [heightNote, setHeightNote] = useState('');
  const [savingHeight, setSavingHeight] = useState(false);

  const [chartWindow, setChartWindow] = useState<'30d' | '90d' | '365d' | 'all'>('90d');
  const [exerciseChartFilter, setExerciseChartFilter] = useState('__ALL__');

  const exerciseList = useMemo(() => {
    const s = new Set<string>();
    for (const w of workouts) s.add(w.exercise);
    return Array.from(s).sort();
  }, [workouts]);

  const cutoffDate = useMemo(() => {
    if (chartWindow === 'all') return null;
    const days = chartWindow === '30d' ? 30 : chartWindow === '90d' ? 90 : 365;
    return getLocalDateDaysAgo(days);
  }, [chartWindow]);

  const windowedWeights = useMemo(
    () => (cutoffDate ? weights.filter((w) => w.recordedDate >= cutoffDate) : weights),
    [weights, cutoffDate]
  );

  const windowedWorkouts = useMemo(
    () => (cutoffDate ? workouts.filter((w) => w.workoutDate >= cutoffDate) : workouts),
    [workouts, cutoffDate]
  );

  const weightChartPoints = useMemo(
    () => buildWeightChartPoints(windowedWeights, unitSystem),
    [windowedWeights, unitSystem]
  );

  const workoutChartData = useMemo(
    () => buildVolumeChartPoints(windowedWorkouts, unitSystem, exerciseChartFilter),
    [windowedWorkouts, unitSystem, exerciseChartFilter]
  );

  const latestWeight = weights[0] ?? null;
  const latestHeight = heights[0] ?? null;
  const bmi =
    latestWeight && latestHeight
      ? calculateBmi(latestWeight.weightKg, latestHeight.heightCm)
      : null;

  const handleWeightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(weightValue);
    if (!Number.isFinite(num) || num <= 0) return;
    setSavingWeight(true);
    try {
      await onAddWeight({
        recordedDate: weightDate,
        weight: num,
        inputUnit: unitSystem,
        note: weightNote.trim(),
      });
      setWeightValue('');
      setWeightNote('');
    } catch {
      // Toast error handled by parent; keep input intact
    } finally {
      setSavingWeight(false);
    }
  };

  const handleHeightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHeight(true);
    try {
      if (unitSystem === 'imperial') {
        const ft = Number.parseInt(heightFeet, 10);
        const inc = Number.parseFloat(heightInches || '0');
        if (!Number.isInteger(ft) || !Number.isFinite(inc)) return;
        await onAddHeight({
          recordedDate: heightDate,
          feet: ft,
          inches: inc,
          inputUnit: 'imperial',
          note: heightNote.trim(),
        });
      } else {
        const cm = Number.parseFloat(heightCmInput);
        if (!Number.isFinite(cm)) return;
        await onAddHeight({
          recordedDate: heightDate,
          heightCm: cm,
          inputUnit: 'metric',
          note: heightNote.trim(),
        });
        setHeightCmInput('');
      }
      setHeightNote('');
    } catch {
      // Toast error handled by parent; keep input intact
    } finally {
      setSavingHeight(false);
    }
  };

  return (
    <div className="form-stack" style={{ gap: 20 }}>
      {/* Summary Strip */}
      <section className="kpi-grid" aria-label="Body measurement summary">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Current Weight</span>
            <Scale size={15} style={{ color: 'var(--accent-cyan)' }} />
          </div>
          <div className="kpi-value mono">
            {latestWeight ? formatWeight(latestWeight.weightKg, unitSystem) : '—'}
          </div>
          <div className="kpi-meta">
            {latestWeight ? `Recorded ${latestWeight.recordedDate}` : 'No entries yet'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Current Height</span>
            <Ruler size={15} style={{ color: 'var(--accent-emerald)' }} />
          </div>
          <div className="kpi-value mono">
            {latestHeight ? formatHeight(latestHeight.heightCm, unitSystem) : '—'}
          </div>
          <div className="kpi-meta">
            {latestHeight ? `Recorded ${latestHeight.recordedDate}` : 'No entries yet'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Calculated BMI</span>
            <span className="badge badge-neutral mono">kg/m²</span>
          </div>
          <div className="kpi-value mono">{bmi !== null ? bmi.toFixed(1) : '—'}</div>
          <div className="kpi-meta">
            {bmi !== null
              ? bmi < 18.5
                ? 'Underweight range'
                : bmi < 25
                  ? 'Healthy range'
                  : bmi < 30
                    ? 'Overweight range'
                    : 'Obese range'
              : 'Requires weight + height'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Monthly Height Prompt</span>
            <Calendar size={15} style={{ color: 'var(--accent-amber)' }} />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.25rem' }}>
            {reminderSettings?.heightPromptDue ? (
              <span style={{ color: 'var(--accent-cyan)' }}>Check-In Due</span>
            ) : (
              <span style={{ color: 'var(--accent-emerald)' }}>Up to Date</span>
            )}
          </div>
          <div className="kpi-meta">
            {reminderSettings?.nextHeightDueDate
              ? `Next prompt: ${reminderSettings.nextHeightDueDate}`
              : 'Prompts once every month'}
          </div>
        </div>
      </section>

      {/* Dual Measurement Loggers */}
      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Record Body Weight</h2>
              <p className="card-subtitle">Logs today’s check-in and resolves weight reminders</p>
            </div>
            <span className="badge badge-cyan mono">{unit}</span>
          </div>

          <form className="form-stack" onSubmit={handleWeightSubmit}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="weight-date">Date</label>
                <input
                  id="weight-date"
                  className="input mono"
                  type="date"
                  value={weightDate}
                  onChange={(e) => setWeightDate(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="weight-value">Weight ({unit})</label>
                <input
                  id="weight-value"
                  className="input mono"
                  type="number"
                  step="0.1"
                  min={unitSystem === 'imperial' ? '44.1' : '20'}
                  max={unitSystem === 'imperial' ? '1102.3' : '500'}
                  placeholder={unitSystem === 'imperial' ? '176.4' : '80.0'}
                  value={weightValue}
                  onChange={(e) => setWeightValue(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="weight-note">Note (optional)</label>
              <input
                id="weight-note"
                className="input"
                type="text"
                maxLength={255}
                placeholder="Morning fasted, post-workout, etc."
                value={weightNote}
                onChange={(e) => setWeightNote(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={savingWeight}>
              <Plus size={16} />
              {savingWeight ? 'Saving Weight...' : 'Record Weight'}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Record Height</h2>
              <p className="card-subtitle">
                Monthly check-in tracked from your last height entry date
              </p>
            </div>
            {reminderSettings?.heightPromptDue ? (
              <span className="badge badge-cyan">Monthly Check Due</span>
            ) : (
              <span className="badge badge-neutral mono">
                {unitSystem === 'imperial' ? 'ft / in' : 'cm'}
              </span>
            )}
          </div>

          <form className="form-stack" onSubmit={handleHeightSubmit}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="height-date">Date</label>
                <input
                  id="height-date"
                  className="input mono"
                  type="date"
                  value={heightDate}
                  onChange={(e) => setHeightDate(e.target.value)}
                  required
                />
              </div>

              {unitSystem === 'metric' ? (
                <div className="field">
                  <label htmlFor="height-cm">Height (cm)</label>
                  <input
                    id="height-cm"
                    className="input mono"
                    type="number"
                    step="0.1"
                    min="50"
                    max="300"
                    placeholder="e.g. 178.0"
                    value={heightCmInput}
                    onChange={(e) => setHeightCmInput(e.target.value)}
                    required
                  />
                </div>
              ) : (
                <div className="form-grid" style={{ gap: 8 }}>
                  <div className="field">
                    <label htmlFor="height-feet">Feet</label>
                    <input
                      id="height-feet"
                      className="input mono"
                      type="number"
                      min="1"
                      max="9"
                      value={heightFeet}
                      onChange={(e) => setHeightFeet(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="height-inches">Inches</label>
                    <input
                      id="height-inches"
                      className="input mono"
                      type="number"
                      step="0.1"
                      min="0"
                      max="11.9"
                      value={heightInches}
                      onChange={(e) => setHeightInches(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="height-note">Note (optional)</label>
              <input
                id="height-note"
                className="input"
                type="text"
                maxLength={255}
                placeholder="Morning standing measurement"
                value={heightNote}
                onChange={(e) => setHeightNote(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-secondary" disabled={savingHeight}>
              <Plus size={16} />
              {savingHeight ? 'Saving Height...' : 'Record Height'}
            </button>
          </form>
        </div>
      </section>

      {/* Progress Charts Controls + Dual Charts */}
      <section className="form-stack" style={{ gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div className="chip-row" role="group" aria-label="Chart date range">
            {(['30d', '90d', '365d', 'all'] as const).map((win) => (
              <button
                key={win}
                type="button"
                className="chip"
                style={
                  chartWindow === win
                    ? {
                        borderColor: 'var(--accent-volt)',
                        background: 'var(--accent-volt-dim)',
                        color: 'var(--accent-volt)',
                      }
                    : undefined
                }
                onClick={() => setChartWindow(win)}
              >
                {win === 'all' ? 'All Time' : win.toUpperCase()}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="chart-exercise-select" className="field-hint">
              Strength Chart Series:
            </label>
            <select
              id="chart-exercise-select"
              className="select"
              style={{ width: 'auto', minWidth: 200 }}
              value={exerciseChartFilter}
              onChange={(e) => setExerciseChartFilter(e.target.value)}
            >
              <option value="__ALL__">Total Session Volume ({unit})</option>
              {exerciseList.map((ex) => (
                <option key={ex} value={ex}>
                  {ex} Top Weight ({unit})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid-2">
          <InteractiveLineChart
            title="Body Weight Progression"
            subtitle={`Hover or touch points to inspect entries (${unit})`}
            points={weightChartPoints}
            unitLabel={unit}
            accentColor="var(--ink)"
            gradientId="meas-weight-grad"
            emptyMessage="No weight entries in this window."
          />

          <InteractiveLineChart
            title={
              exerciseChartFilter === '__ALL__'
                ? 'Training Volume Progression'
                : `${exerciseChartFilter} Max Load`
            }
            subtitle={
              exerciseChartFilter === '__ALL__'
                ? `Daily sets × reps × load (${workoutChartData.unit})`
                : `Heaviest logged load per session (${workoutChartData.unit})`
            }
            points={workoutChartData.points}
            unitLabel={workoutChartData.unit}
            accentColor="var(--ink-2)"
            gradientId="meas-vol-grad"
            emptyMessage="Log workouts to inspect strength & volume progression."
          />
        </div>
      </section>

      {/* Measurement History Tables */}
      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Weight History</h3>
              <p className="card-subtitle">
                {weights.length} logged {weights.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>

          {weights.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>No body weight entries yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Weight</th>
                    <th>Change</th>
                    <th>Note</th>
                    <th style={{ textAlign: 'right' }}>Delete</th>
                  </tr>
                </thead>
                <tbody>
                  {weights.map((entry, idx) => {
                    const prev = weights[idx + 1];
                    const delta = prev
                      ? kgToDisplayWeight(entry.weightKg, unitSystem) -
                        kgToDisplayWeight(prev.weightKg, unitSystem)
                      : null;
                    return (
                      <tr key={entry.id}>
                        <td className="mono">{entry.recordedDate}</td>
                        <td className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>
                          {formatWeight(entry.weightKg, unitSystem)}
                        </td>
                        <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {delta !== null
                            ? `${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit}`
                            : '—'}
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{entry.note || '—'}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--accent-coral)' }}
                            onClick={() => onDeleteWeight(entry.id)}
                            aria-label={`Delete weight entry on ${entry.recordedDate}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Height History</h3>
              <p className="card-subtitle">
                {heights.length} logged {heights.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>

          {heights.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>No height entries yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Height</th>
                    <th>Note</th>
                    <th style={{ textAlign: 'right' }}>Delete</th>
                  </tr>
                </thead>
                <tbody>
                  {heights.map((entry) => (
                    <tr key={entry.id}>
                      <td className="mono">{entry.recordedDate}</td>
                      <td className="mono" style={{ color: 'var(--accent-emerald)', fontWeight: 600 }}>
                        {formatHeight(entry.heightCm, unitSystem)}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{entry.note || '—'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-coral)' }}
                          onClick={() => onDeleteHeight(entry.id)}
                          aria-label={`Delete height entry on ${entry.recordedDate}`}
                        >
                          <Trash2 size={14} />
                        </button>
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
