import React, { useState } from 'react';
import { KeyRound, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import type { UnitSystem, UserProfile } from '../../shared/types.ts';

interface AccountViewProps {
  user: UserProfile;
  onUpdateUnits: (unitSystem: UnitSystem) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onRevokeOtherSessions: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const AccountView: React.FC<AccountViewProps> = ({
  user,
  onUpdateUnits,
  onChangePassword,
  onRevokeOtherSessions,
  onLogout,
}) => {
  const [unitSaving, setUnitSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const handleSelectUnit = async (nextUnit: UnitSystem) => {
    if (nextUnit === user.unitSystem) return;
    setUnitSaving(true);
    try {
      await onUpdateUnits(nextUnit);
    } finally {
      setUnitSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }

    setPwSaving(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (err instanceof Error) {
        setPwError(err.message);
      }
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="form-stack" style={{ gap: 20 }}>
      <section className="grid-2">
        {/* Account & Units */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Account Profile &amp; Units</h2>
              <p className="card-subtitle">
                Configure display units across workouts, charts, and measurements
              </p>
            </div>
            <span className="badge badge-volt">
              <UserCheck size={13} /> {user.userId}
            </span>
          </div>

          <div className="form-stack">
            <div className="switch-row">
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Unique User ID
                </div>
                <div className="mono" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                  {user.userId}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Member Since
                </div>
                <div className="mono" style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  {new Date(user.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="field">
              <label>Measurement Unit System</label>
              <div className="unit-cards">
                <button
                  type="button"
                  disabled={unitSaving}
                  className={`unit-card ${user.unitSystem === 'metric' ? 'active' : ''}`}
                  onClick={() => handleSelectUnit('metric')}
                >
                  <div style={{ fontWeight: 700 }}>Metric</div>
                  <div className="field-hint">Kilograms (kg) &amp; Centimeters (cm)</div>
                </button>
                <button
                  type="button"
                  disabled={unitSaving}
                  className={`unit-card ${user.unitSystem === 'imperial' ? 'active' : ''}`}
                  onClick={() => handleSelectUnit('imperial')}
                >
                  <div style={{ fontWeight: 700 }}>Imperial</div>
                  <div className="field-hint">Pounds (lbs) &amp; Feet / Inches (ft/in)</div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Password Change */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Update Password</h2>
              <p className="card-subtitle">
                Hashed exclusively with Argon2id (64 MiB memory cost)
              </p>
            </div>
            <span className="badge badge-emerald mono">Argon2id</span>
          </div>

          {pwError && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
              <span>{pwError}</span>
            </div>
          )}

          <form className="form-stack" onSubmit={handlePasswordSubmit}>
            <div className="field">
              <label htmlFor="pw-current">Current Password</label>
              <input
                id="pw-current"
                className="input"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="pw-new">New Password</label>
              <input
                id="pw-new"
                className="input"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="pw-confirm">Confirm New Password</label>
              <input
                id="pw-confirm"
                className="input"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={pwSaving}>
              <KeyRound size={16} />
              {pwSaving ? 'Re-hashing with Argon2id...' : 'Change Password'}
            </button>
          </form>
        </div>
      </section>

      {/* Session & Security Controls */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Sessions &amp; Security Posture</h3>
            <p className="card-subtitle">
              Manage active sessions across devices and inspect active protections
            </p>
          </div>
          <ShieldCheck size={20} style={{ color: 'var(--accent-volt)' }} />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div className="telemetry-tile">
            <div className="label">Password Storage</div>
            <div className="value mono" style={{ fontSize: '0.95rem' }}>
              Argon2id PHC Only
            </div>
          </div>
          <div className="telemetry-tile">
            <div className="label">Database Access</div>
            <div className="value mono" style={{ fontSize: '0.95rem' }}>
              Prepared Statements
            </div>
          </div>
          <div className="telemetry-tile">
            <div className="label">Session &amp; CSRF</div>
            <div className="value mono" style={{ fontSize: '0.95rem' }}>
              HttpOnly + Synchronizer
            </div>
          </div>
          <div className="telemetry-tile">
            <div className="label">API Protection</div>
            <div className="value mono" style={{ fontSize: '0.95rem' }}>
              10 req/min/IP · br/gzip
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onRevokeOtherSessions}>
            Sign Out Other Sessions
          </button>
          <button type="button" className="btn btn-danger" onClick={onLogout}>
            <LogOut size={16} /> Sign Out of Gymlog
          </button>
        </div>
      </section>
    </div>
  );
};
