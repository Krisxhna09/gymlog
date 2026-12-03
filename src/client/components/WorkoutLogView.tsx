import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import type { UnitSystem, WorkoutEntry } from '../../shared/types.ts';
import {
  formatLocalDateYmd,
  formatWeight,
  getLocalDateDaysAgo,
  kgToDisplayWeight,
  weightUnitLabel,
} from '../../shared/units.ts';

interface WorkoutLogViewProps {
  unitSystem: UnitSystem;
  workouts: WorkoutEntry[];
  onCreateWorkout: (payload: {
    workoutDate: string;
    exercise: string;
    sets: number;
    reps: number;
    weight: number;
    inputUnit: UnitSystem;
    notes: string;
  }) => Promise<void>;
  onUpdateWorkout: (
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
  ) => Promise<void>;
  onDeleteWorkout: (id: number) => Promise<void>;
}

const DEFAULT_EXERCISES = [
  'Barbell Bench Press',
  'Back Squat',
  'Deadlift',
  'Overhead Press',
  'Barbell Row',
  'Pull-Ups',
  'Romanian Deadlift',
  'Lat Pulldown',
];

export const WorkoutLogView: React.FC<WorkoutLogViewProps> = ({
  unitSystem,
  workouts,
  onCreateWorkout,
  onUpdateWorkout,
  onDeleteWorkout,
}) => {
  const unit = weightUnitLabel(unitSystem);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [workoutDate, setWorkoutDate] = useState(formatLocalDateYmd());
  const [exercise, setExercise] = useState('');
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('8');
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [exerciseFilter, setExerciseFilter] = useState('__ALL__');
  const [dateRange, setDateRange] = useState<'all' | '7d' | '30d' | '90d'>('all');

  const exerciseOptions = useMemo(() => {
    const unique = new Set<string>(DEFAULT_EXERCISES);
    for (const w of workouts) unique.add(w.exercise);
    return Array.from(unique).sort();
  }, [workouts]);

  const userLoggedExercises = useMemo(() => {
    const unique = new Set<string>();
    for (const w of workouts) unique.add(w.exercise);
    return Array.from(unique).sort();
  }, [workouts]);

  const filteredWorkouts = useMemo(() => {
    let cutoff: string | null = null;
    if (dateRange !== 'all') {
      const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
      cutoff = getLocalDateDaysAgo(days);
    }

    const q = searchQuery.trim().toLowerCase();
    return workouts.filter((w) => {
      if (cutoff && w.workoutDate < cutoff) return false;
      if (exerciseFilter !== '__ALL__' && w.exercise !== exerciseFilter) return false;
      if (
        q &&
        !w.exercise.toLowerCase().includes(q) &&
        !w.notes.toLowerCase().includes(q) &&
        !w.workoutDate.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [workouts, searchQuery, exerciseFilter, dateRange]);

  const totalFilteredVolume = useMemo(() => {
    let total = 0;
    for (const w of filteredWorkouts) {
      total += w.sets * w.reps * kgToDisplayWeight(w.weightKg, unitSystem);
    }
    return Math.round(total);
  }, [filteredWorkouts, unitSystem]);

  const previewVolume = useMemo(() => {
    const s = Number.parseInt(sets, 10);
    const r = Number.parseInt(reps, 10);
    const w = Number.parseFloat(weight);
    if (!Number.isFinite(s) || !Number.isFinite(r) || !Number.isFinite(w) || s < 1 || r < 1 || w < 0) {
      return null;
    }
    return Math.round(s * r * w);
  }, [sets, reps, weight]);

  const resetForm = () => {
    setEditingId(null);
    setWorkoutDate(formatLocalDateYmd());
    setExercise('');
    setSets('3');
    setReps('8');
    setWeight('');
    setNotes('');
  };

  const handleEdit = (entry: WorkoutEntry) => {
    setEditingId(entry.id);
    setWorkoutDate(entry.workoutDate);
    setExercise(entry.exercise);
    setSets(String(entry.sets));
    setReps(String(entry.reps));
    setWeight(String(kgToDisplayWeight(entry.weightKg, unitSystem)));
    setNotes(entry.notes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const setsNum = Number.parseInt(sets, 10);
    const repsNum = Number.parseInt(reps, 10);
    const weightNum = weight.trim() === '' ? 0 : Number.parseFloat(weight);

    if (!exercise.trim() || !Number.isInteger(setsNum) || !Number.isInteger(repsNum) || !Number.isFinite(weightNum)) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        workoutDate,
        exercise: exercise.trim(),
        sets: setsNum,
        reps: repsNum,
        weight: weightNum,
        inputUnit: unitSystem,
        notes: notes.trim(),
      };
      if (editingId !== null) {
        await onUpdateWorkout(editingId, payload);
      } else {
        await onCreateWorkout(payload);
      }
      resetForm();
    } catch {
      // Toast error handled by parent; keep form values intact
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-stack" style={{ gap: 20 }}>
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {editingId !== null ? 'Edit Workout Entry' : 'Log Workout Set Group'}
            </h2>
            <p className="card-subtitle">
              Record exercise, sets, reps, and load in {unit} (stored canonically in MySQL)
            </p>
          </div>
          {previewVolume !== null && (
            <span className="badge badge-volt mono">
              Session Volume: {previewVolume.toLocaleString()} {unit}
            </span>
          )}
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="workout-date">Date</label>
              <input
                id="workout-date"
                className="input mono"
                type="date"
                value={workoutDate}
                onChange={(e) => setWorkoutDate(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="workout-exercise">Exercise</label>
              <input
                id="workout-exercise"
                className="input"
                type="text"
                list="exercise-suggestions"
                placeholder="e.g. Back Squat"
                value={exercise}
                onChange={(e) => setExercise(e.target.value)}
                maxLength={120}
                required
              />
              <datalist id="exercise-suggestions">
                {exerciseOptions.map((ex) => (
                  <option key={ex} value={ex} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="chip-row" aria-label="Quick exercise suggestions">
            {DEFAULT_EXERCISES.slice(0, 6).map((ex) => (
              <button
                key={ex}
                type="button"
                className="chip"
                onClick={() => setExercise(ex)}
              >
                {ex}
              </button>
            ))}
          </div>

          <div className="form-grid-3">
            <div className="field">
              <label htmlFor="workout-sets">Sets</label>
              <input
                id="workout-sets"
                className="input mono"
                type="number"
                min="1"
                max="100"
                value={sets}
                onChange={(e) => setSets(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="workout-reps">Reps per Set</label>
              <input
                id="workout-reps"
                className="input mono"
                type="number"
                min="1"
                max="1000"
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="workout-weight">Weight ({unit})</label>
              <input
                id="workout-weight"
                className="input mono"
                type="number"
                step="0.5"
                min="0"
                max={unitSystem === 'imperial' ? '4409' : '2000'}
                placeholder="0 for bodyweight"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="workout-notes">Notes (optional)</label>
            <input
              id="workout-notes"
              className="input"
              type="text"
              maxLength={500}
              placeholder="Tempo, RPE, rest interval, or cue..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Plus size={16} />
              {submitting
                ? 'Saving...'
                : editingId !== null
                  ? 'Save Changes'
                  : 'Log Workout'}
            </button>
            {editingId !== null && (
              <button type="button" className="btn btn-secondary" onClick={resetForm}>
                <X size={16} /> Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Workout History</h3>
            <p className="card-subtitle">
              {filteredWorkouts.length} {filteredWorkouts.length === 1 ? 'entry' : 'entries'} ·
              Total Volume{' '}
              <span className="mono">
                {totalFilteredVolume.toLocaleString()} {unit}
              </span>
            </p>
          </div>
        </div>

        <div className="form-grid-3" style={{ marginBottom: 16 }}>
          <div className="field">
            <label htmlFor="filter-search">Search</label>
            <div className="input-with-btn">
              <input
                id="filter-search"
                className="input"
                type="search"
                placeholder="Exercise, note, or date"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <span className="input-icon-btn" aria-hidden="true">
                <Search size={16} />
              </span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="filter-exercise">Exercise</label>
            <select
              id="filter-exercise"
              className="select"
              value={exerciseFilter}
              onChange={(e) => setExerciseFilter(e.target.value)}
            >
              <option value="__ALL__">All Exercises</option>
              {userLoggedExercises.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-range">Timeframe</label>
            <select
              id="filter-range"
              className="select"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'all' | '7d' | '30d' | '90d')}
            >
              <option value="all">All Time</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
          </div>
        </div>

        {filteredWorkouts.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', padding: '20px 0' }}>
            No matching workouts found.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Exercise</th>
                  <th>Sets × Reps</th>
                  <th>Weight</th>
                  <th>Volume</th>
                  <th>Notes</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredWorkouts.map((w) => {
                  const displayW = kgToDisplayWeight(w.weightKg, unitSystem);
                  const vol = Math.round(w.sets * w.reps * displayW);
                  return (
                    <tr key={w.id}>
                      <td className="mono" style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {w.workoutDate}
                      </td>
                      <td style={{ fontWeight: 600 }}>{w.exercise}</td>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {w.sets} × {w.reps}
                      </td>
                      <td className="mono" style={{ color: 'var(--accent-volt)', whiteSpace: 'nowrap' }}>
                        {formatWeight(w.weightKg, unitSystem)}
                      </td>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {vol.toLocaleString()} {unit}
                      </td>
                      <td style={{ color: 'var(--text-muted)', maxWidth: 220 }}>
                        {w.notes || '—'}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleEdit(w)}
                          aria-label={`Edit ${w.exercise} on ${w.workoutDate}`}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--accent-coral)' }}
                          onClick={() => onDeleteWorkout(w.id)}
                          aria-label={`Delete ${w.exercise} on ${w.workoutDate}`}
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
      </section>
    </div>
  );
};
