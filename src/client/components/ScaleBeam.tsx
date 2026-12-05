import React, { useEffect, useRef, useState } from 'react';

export interface BeamRow {
  id: string;
  label: string;
  sublabel?: string;
  /** Value in display units; null hides the poise. */
  value: number | null;
  max: number;
  /** Distance between major graduations. */
  step: number;
  /** Distance between numbered graduations (a multiple of step). */
  labelEvery: number;
  unit: string;
  decimals?: number;
}

export type PointerState = 'balanced' | 'open';

interface ScaleBeamProps {
  rows: BeamRow[];
  pointerState: PointerState;
  pointerLabel: string;
  ariaLabel: string;
  /** Slide poises in from zero on first render. */
  animate?: boolean;
}

const NICE_STEPS = [1, 2, 2.5, 5, 10, 20, 25, 50, 100];

/** Picks a graduated range that comfortably holds `value` with ~20-30 major marks. */
export function beamScaleFor(
  value: number,
  floorMax: number
): { max: number; step: number; labelEvery: number } {
  const target = Math.max(floorMax, value * 1.2);
  const rough = target / 24;
  const step = NICE_STEPS.find((s) => s >= rough) ?? 100;
  const labelEvery = step * 5;
  const max = Math.ceil(target / labelEvery) * labelEvery;
  return { max, step, labelEvery };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

const SETTLE_MS = 1500;

function useSettle(animate: boolean): number {
  const reduced = usePrefersReducedMotion();
  const [progress, setProgress] = useState(animate && !reduced ? 0 : 1);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (!animate || reduced) {
      setProgress(1);
      return;
    }
    let frame = 0;
    const tick = (now: number) => {
      if (startRef.current === null) startRef.current = now;
      const t = Math.min(1, (now - startRef.current) / SETTLE_MS);
      // Exponential ease-out: poise decelerates into its notch.
      setProgress(t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, reduced]);

  return progress;
}

export const ScaleBeam: React.FC<ScaleBeamProps> = ({
  rows,
  pointerState,
  pointerLabel,
  ariaLabel,
  animate = false,
}) => {
  const progress = useSettle(animate);

  return (
    <div className="beam" role="group" aria-label={ariaLabel}>
      {rows.map((row) => {
        const majors = Math.max(1, Math.round(row.max / row.step));
        const labels: number[] = [];
        for (let v = 0; v <= row.max + 1e-9; v += row.labelEvery) labels.push(v);
        const hasValue = row.value !== null && Number.isFinite(row.value);
        const settled = hasValue ? (row.value as number) * progress : 0;
        const pct = hasValue ? Math.min(100, Math.max(0, (settled / row.max) * 100)) : 0;
        const finalPct = hasValue ? Math.min(100, ((row.value as number) / row.max) * 100) : 0;
        const align = finalPct > 82 ? 'end' : finalPct < 12 ? 'start' : 'center';
        const decimals = row.decimals ?? 1;

        return (
          <div className="beam-row" key={row.id}>
            <div className="beam-label">
              <span className="beam-label-name">{row.label}</span>
              {row.sublabel && <span className="beam-label-sub">{row.sublabel}</span>}
            </div>

            <div className="beam-track">
              <div
                className="beam-bar"
                style={
                  {
                    '--minor': `${100 / (majors * 5)}%`,
                    '--major': `${100 / majors}%`,
                  } as React.CSSProperties
                }
                aria-hidden="true"
              >
                <span className="beam-ticks" />
                {labels.map((v, idx) => (
                  <span
                    key={v}
                    className={`beam-num ${idx % 2 === 1 ? 'beam-num-odd' : ''} ${
                      idx === 0 ? 'beam-num-first' : idx === labels.length - 1 ? 'beam-num-last' : ''
                    }`}
                    style={{ left: `${(v / row.max) * 100}%` }}
                  >
                    {v}
                  </span>
                ))}
              </div>

              {hasValue ? (
                <div className={`poise poise-${align}`} style={{ left: `${pct}%` }}>
                  <span className="poise-reading">
                    {settled.toFixed(decimals)}
                    <small>{row.unit}</small>
                  </span>
                  <span className="poise-body" aria-hidden="true" />
                </div>
              ) : (
                <div className="poise poise-empty poise-start" style={{ left: 0 }}>
                  <span className="poise-reading">
                    —<small>{row.unit}</small>
                  </span>
                  <span className="poise-body" aria-hidden="true" />
                </div>
              )}
              <span className="sr-only">
                {row.label}: {hasValue ? `${(row.value as number).toFixed(decimals)} ${row.unit}` : 'no reading'}
              </span>
            </div>
          </div>
        );
      })}

      <div className={`beam-pointer beam-pointer-${pointerState}`}>
        <div className="beam-loop" aria-hidden="true">
          <span className="beam-needle" />
        </div>
        <span className="beam-pointer-label">{pointerLabel}</span>
      </div>
    </div>
  );
};

/** The Gymlog maker's mark: a graduated beam, its poise and the balance pointer. */
export const BrandMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    aria-hidden="true"
    className="brand-glyph"
  >
    <rect x="1" y="1" width="30" height="30" rx="5" fill="var(--ink)" />
    <rect x="5" y="14" width="18" height="4" rx="1" fill="var(--enamel)" />
    <path d="M7 14v-2.5M10 14v-1.5M13 14v-2.5M16 14v-1.5M19 14v-2.5" stroke="var(--enamel)" strokeWidth="1" />
    <rect x="13.5" y="11" width="4" height="10" rx="1" fill="var(--signal)" />
    <path d="M24.5 10.5h3v11h-3z" fill="none" stroke="var(--enamel)" strokeWidth="1.2" />
    <path d="M23 16h4.5" stroke="var(--signal)" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);
