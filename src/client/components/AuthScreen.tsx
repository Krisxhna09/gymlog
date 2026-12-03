import React, { useState } from 'react';
import { Activity, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import type { BootstrapPayload, UnitSystem } from '../../shared/types.ts';
import { api, ApiError } from '../api/client.ts';

interface AuthScreenProps {
  onSuccess: (payload: BootstrapPayload) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [unitSystem, setUnitSystem] = useState<UnitSystem>('metric');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detectedTimezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedId = userId.trim();
    if (!trimmedId) {
      setError('Please enter your User ID.');
      return;
    }

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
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
        setError('Unable to reach server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand-mark">
          <div className="brand-badge" aria-hidden="true">
            <Activity size={22} />
          </div>
          <div>
            <div className="brand-name">GYMLOG</div>
            <div className="brand-tag">Performance &amp; Telemetry</div>
          </div>
        </div>

        <h1 className="auth-headline">
          Every rep, every <span className="accent">kilogram</span>, zero guesswork.
        </h1>

        <p className="auth-subcopy">
          Track strength sessions, monitor body weight trends, receive smart weigh-in &amp;
          monthly height prompts, and switch seamlessly between Metric and Imperial units.
        </p>

        <div className="auth-telemetry-grid">
          <div className="telemetry-tile">
            <div className="label">Password Security</div>
            <div className="value mono">Argon2id</div>
          </div>
          <div className="telemetry-tile">
            <div className="label">Unit Support</div>
            <div className="value">kg / lbs</div>
          </div>
          <div className="telemetry-tile">
            <div className="label">Smart Alerts</div>
            <div className="value">In-App &amp; Push</div>
          </div>
        </div>
      </section>

      <section className="auth-card" aria-label="Authentication">
        <div className="segmented-tabs" role="tablist">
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
            Sign In
          </button>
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
            Create Account
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            <span>{error}</span>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="auth-userid">Unique User ID</label>
            <input
              id="auth-userid"
              className="input mono"
              type="text"
              autoComplete="username"
              placeholder="e.g. alex_lifts"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              maxLength={32}
              required
            />
            {mode === 'register' && (
              <span className="field-hint">
                3–32 characters: letters, numbers, dot, underscore, or hyphen.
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
                placeholder="Enter password"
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
                Minimum 8 characters with at least one letter and one number or symbol.
              </span>
            )}
          </div>

          {mode === 'register' && (
            <>
              <div className="field">
                <label htmlFor="auth-confirm-password">Confirm Password</label>
                <input
                  id="auth-confirm-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  maxLength={128}
                  required
                />
              </div>

              <div className="field">
                <label>Preferred Unit System</label>
                <div className="unit-cards">
                  <button
                    type="button"
                    className={`unit-card ${unitSystem === 'metric' ? 'active' : ''}`}
                    onClick={() => setUnitSystem('metric')}
                  >
                    <div style={{ fontWeight: 700 }}>Metric</div>
                    <div className="field-hint">Weights in kg · Height in cm</div>
                  </button>
                  <button
                    type="button"
                    className={`unit-card ${unitSystem === 'imperial' ? 'active' : ''}`}
                    onClick={() => setUnitSystem('imperial')}
                  >
                    <div style={{ fontWeight: 700 }}>Imperial</div>
                    <div className="field-hint">Weights in lbs · Height in ft / in</div>
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ marginTop: 6, width: '100%' }}
          >
            <Lock size={16} />
            {submitting
              ? mode === 'login'
                ? 'Signing In...'
                : 'Creating Account...'
              : mode === 'login'
                ? 'Sign In to Gymlog'
                : 'Register & Start Tracking'}
          </button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--text-muted)',
              fontSize: '0.78rem',
              marginTop: 4,
            }}
          >
            <ShieldCheck size={15} style={{ color: 'var(--accent-volt)', flexShrink: 0 }} />
            <span>
              Argon2id password hashing · MySQL prepared statements · CSRF &amp; rate-limit
              protected
            </span>
          </div>
        </form>
      </section>
    </main>
  );
};
