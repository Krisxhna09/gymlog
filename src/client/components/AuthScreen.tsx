import React, { useRef, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import type { BootstrapPayload, UnitSystem } from '../../shared/types.ts';
import { api, ApiError } from '../api/client.ts';
import { BrandMark, ScaleBeam, type BeamRow } from './ScaleBeam.tsx';
import { useScrollReveal } from './useScrollReveal.ts';

interface AuthScreenProps {
  onSuccess: (payload: BootstrapPayload) => void;
}

type Mode = 'login' | 'register';

/* Sample record shown on the landing page. Labelled as sample data in the UI. */
const SAMPLE_BEAM: BeamRow[] = [
  {
    id: 'body',
    label: 'Body weight',
    sublabel: 'Weigh-in, 07:12',
    value: 82.4,
    max: 200,
    step: 10,
    labelEvery: 50,
    unit: 'kg',
  },
  {
    id: 'bar',
    label: 'Top lift',
    sublabel: 'Back squat, 5 × 3',
    value: 160,
    max: 250,
    step: 10,
    labelEvery: 50,
    unit: 'kg',
  },
];

interface SampleDay {
  date: string;
  weigh: number | null;
  gapNote?: string;
  session: string | null;
  sets?: number;
  reps?: number;
  load?: number;
}

const SAMPLE_WEEK: SampleDay[] = [
  { date: 'Sat 05 Dec', weigh: 82.4, session: 'Back squat', sets: 5, reps: 3, load: 160 },
  { date: 'Fri 04 Dec', weigh: 82.6, session: null },
  {
    date: 'Thu 03 Dec',
    weigh: null,
    gapNote: 'Missed: snoozed',
    session: 'Bench press',
    sets: 5,
    reps: 5,
    load: 102.5,
  },
  { date: 'Wed 02 Dec', weigh: 82.9, session: 'Deadlift', sets: 3, reps: 3, load: 190 },
  { date: 'Tue 01 Dec', weigh: 83.0, session: 'Back squat', sets: 5, reps: 5, load: 145 },
  { date: 'Mon 30 Nov', weigh: 83.1, session: null },
  { date: 'Sun 29 Nov', weigh: 83.3, session: 'Overhead press', sets: 5, reps: 5, load: 62.5 },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<Mode>('register');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [unitSystem, setUnitSystem] = useState<UnitSystem>('metric');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const userIdRef = useRef<HTMLInputElement>(null);
  const formPlateRef = useRef<HTMLElement>(null);
  const landingRef = useRef<HTMLDivElement>(null);

  useScrollReveal(landingRef);

  const detectedTimezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();

  const goTo = (next: Mode) => {
    setMode(next);
    setError(null);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    formPlateRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    window.setTimeout(() => userIdRef.current?.focus({ preventScroll: true }), 250);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedId = userId.trim();
    if (!trimmedId) {
      setError('Enter your user ID.');
      return;
    }

    if (mode === 'register') {
      if (password.length < 8) {
        setError('Use at least 8 characters for your password.');
        return;
      }
      if (password !== confirmPassword) {
        setError('The two passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload =
        mode === 'login'
          ? await api.login({ userId: trimmedId, password })
          : await api.register({
              userId: trimmedId,
              password,
              unitSystem,
              timezone: detectedTimezone,
            });
      onSuccess(payload);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not reach the server. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="landing" ref={landingRef}>
      <div className="landing-wrap">
        <header className="landing-header">
          <div className="brand-mark">
            <BrandMark size={30} />
            <div>
              <div className="brand-name">GYMLOG</div>
              <div className="brand-tag">Body &amp; strength record</div>
            </div>
          </div>
          <div className="landing-header-actions">
            <span className="hide-sm">Already logging?</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => goTo('login')}>
              Sign in
            </button>
          </div>
        </header>

        <main>
          <section
            className="landing-beam"
            aria-labelledby="landing-headline"
            data-reveal=""
          >
            <ScaleBeam
              rows={SAMPLE_BEAM}
              pointerState="balanced"
              pointerLabel="Logged today"
              ariaLabel="Sample reading: body weight 82.4 kilograms and a 160 kilogram back squat on one scale"
              animate
            />
            <div className="landing-beam-caption">
              <span>Sample record. Your own numbers replace it the moment you log.</span>
              <span>Reads in kg / cm or lbs / ft-in</span>
            </div>
          </section>

          <section className="landing-hero">
            <div className="landing-head" data-reveal="">
              <h1 className="landing-headline" id="landing-headline">
                Your bodyweight and your bar, on one beam.
              </h1>
            </div>
            <div className="landing-lede-block" data-reveal="">
              <p className="landing-lede">
                Gymlog keeps every set and every weigh-in in one record. Volume, personal records
                and estimated 1RM sit beside your weight trend and BMI, so you can see whether your
                body and your lifts are moving the way your program intends.
              </p>
              <div className="landing-facts">
                <span>
                  <Check size={16} aria-hidden="true" /> Log a set in seconds
                </span>
                <span>
                  <Check size={16} aria-hidden="true" /> Daily weigh-in reminders
                </span>
                <span>
                  <Check size={16} aria-hidden="true" /> Installs on your phone
                </span>
              </div>
            </div>

            <section
              className="auth-card"
              aria-labelledby="auth-card-title"
              ref={formPlateRef}
              data-reveal=""
            >
              <h2 className="auth-card-title" id="auth-card-title">
                {mode === 'register' ? 'Start your record' : 'Welcome back'}
              </h2>
              <p className="auth-card-sub">
                {mode === 'register'
                  ? 'Choose a user ID. No email needed.'
                  : 'Sign in to log today’s session.'}
              </p>

              <div
                className="segmented-tabs"
                role="tablist"
                aria-label="Account"
                data-active={mode === 'login' ? '1' : '0'}
              >
                <span className="segmented-lens" aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={`segmented-tab ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                >
                  Create account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  className={`segmented-tab ${mode === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                >
                  Sign in
                </button>
              </div>

              {error && (
                <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
                  <span>{error}</span>
                </div>
              )}

              <form key={mode} className="form-stack auth-form" onSubmit={handleSubmit} noValidate>
                <div className="field">
                  <label htmlFor="auth-userid">User ID</label>
                  <input
                    id="auth-userid"
                    ref={userIdRef}
                    className="input"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="alex_lifts"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    maxLength={32}
                    required
                  />
                  {mode === 'register' && (
                    <span className="field-hint">
                      3–32 characters: letters, numbers, dot, underscore or hyphen.
                    </span>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="auth-password">Password</label>
                  <div className="input-with-btn">
                    <input
                      id="auth-password"
                      className="input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      maxLength={128}
                      required
                    />
                    <button
                      type="button"
                      className="input-icon-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {mode === 'register' && (
                    <span className="field-hint">
                      Include at least one letter and one number or symbol.
                    </span>
                  )}
                </div>

                {mode === 'register' && (
                  <>
                    <div className="field">
                      <label htmlFor="auth-confirm-password">Confirm password</label>
                      <input
                        id="auth-confirm-password"
                        className="input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Type it again"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        maxLength={128}
                        required
                      />
                    </div>

                    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                      <legend
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: 'var(--ink-2)',
                          marginBottom: 6,
                          padding: 0,
                        }}
                      >
                        Units
                      </legend>
                      <div className="unit-cards">
                        <button
                          type="button"
                          aria-pressed={unitSystem === 'metric'}
                          className={`unit-card ${unitSystem === 'metric' ? 'active' : ''}`}
                          onClick={() => setUnitSystem('metric')}
                        >
                          <span style={{ fontWeight: 700 }}>Metric</span>
                          <span className="field-hint">kg · cm</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={unitSystem === 'imperial'}
                          className={`unit-card ${unitSystem === 'imperial' ? 'active' : ''}`}
                          onClick={() => setUnitSystem('imperial')}
                        >
                          <span style={{ fontWeight: 700 }}>Imperial</span>
                          <span className="field-hint">lbs · ft-in</span>
                        </button>
                      </div>
                    </fieldset>
                  </>
                )}

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={submitting}
                  style={{ marginTop: 4, width: '100%' }}
                >
                  {submitting
                    ? mode === 'login'
                      ? 'Signing in…'
                      : 'Creating your record…'
                    : mode === 'login'
                      ? 'Sign in'
                      : 'Create account'}
                  {!submitting && <ArrowRight size={17} aria-hidden="true" />}
                </button>

                <div className="auth-foot">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>
                    Passwords hashed with Argon2id. Requests protected against CSRF and rate
                    limited.
                  </span>
                </div>
              </form>
            </section>
          </section>

          <section className="landing-record" aria-labelledby="record-heading">
            <div>
              <div data-reveal="">
                <h2 className="landing-h2" id="record-heading">
                  Every weigh‑in sits next to every session.
                </h2>
                <p>
                  Lifters cut, bulk and peak against a scale and a bar at the same time. Gymlog
                  reads them together, and marks the days the record went quiet instead of hiding
                  them.
                </p>
              </div>

              <dl className="spec-list">
                <div data-reveal="">
                  <dt>Logs</dt>
                  <dd>Exercise, sets, reps, load and notes. Volume is worked out for you.</dd>
                </div>
                <div data-reveal="">
                  <dt>Reads</dt>
                  <dd>7-day volume, best lifts, estimated 1RM, weight trend and BMI.</dd>
                </div>
                <div data-reveal="">
                  <dt>Reminds</dt>
                  <dd>
                    A daily weigh-in at your time and timezone, a monthly height check, in-app or
                    as a push notification. Snooze for 15 minutes up to tomorrow.
                  </dd>
                </div>
                <div data-reveal="">
                  <dt>Converts</dt>
                  <dd>Switch between kg / cm and lbs / ft-in at any time. History converts with you.</dd>
                </div>
              </dl>
            </div>

            <div className="record-plate" data-reveal="">
              <div className="record-plate-head">
                <strong>Week of 29 Nov</strong>
                <span className="sample-tag">Sample data</span>
              </div>
              <div className="table-wrap">
                <table className="record-table">
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col">Weigh-in</th>
                      <th scope="col">Session</th>
                      <th scope="col" className="r hide-xs">
                        Volume
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {SAMPLE_WEEK.map((d, idx) => {
                      const volume =
                        d.sets && d.reps && d.load ? Math.round(d.sets * d.reps * d.load) : null;
                      return (
                        <tr key={d.date} className={`ink-${idx}`}>
                          <td style={{ whiteSpace: 'nowrap' }}>{d.date}</td>
                          <td>
                            {d.weigh !== null ? (
                              <span className="num">{d.weigh.toFixed(1)} kg</span>
                            ) : (
                              <span className="gap-tag">{d.gapNote}</span>
                            )}
                          </td>
                          <td>
                            {d.session ? (
                              <>
                                <div style={{ fontWeight: 600 }}>{d.session}</div>
                                <div className="num" style={{ fontSize: '0.88rem', opacity: 0.85 }}>
                                  {d.sets} × {d.reps} @ {d.load} kg
                                </div>
                              </>
                            ) : (
                              <span style={{ opacity: 0.8 }}>Rest</span>
                            )}
                          </td>
                          <td className="r num hide-xs">
                            {volume !== null ? `${volume.toLocaleString('en-US')} kg` : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="landing-close">
            <h2 data-reveal="">
              Put your first weigh‑in on the beam today.
            </h2>
            <div data-reveal="">
              <button type="button" className="btn btn-primary btn-lg" onClick={() => goTo('register')}>
                Create account <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </section>
        </main>

        <footer className="landing-footer">
          <span>Gymlog v1.0</span>
          <span>Works in any modern browser. Add it to your home screen to use it like an app.</span>
        </footer>
      </div>
    </div>
  );
};
