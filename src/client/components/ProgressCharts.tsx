import React, { useMemo, useState } from 'react';
import type { UnitSystem } from '../../shared/types.ts';
import { kgToDisplayWeight, weightUnitLabel } from '../../shared/units.ts';

export interface ChartPoint {
  label: string;
  value: number;
  sublabel?: string;
}

interface InteractiveLineChartProps {
  title: string;
  subtitle?: string;
  points: ChartPoint[];
  unitLabel: string;
  accentColor?: string;
  gradientId: string;
  emptyMessage: string;
  height?: number;
}

export const InteractiveLineChart: React.FC<InteractiveLineChartProps> = ({
  title,
  subtitle,
  points,
  unitLabel,
  accentColor = '#15191D',
  gradientId,
  emptyMessage,
  height = 230,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 680;
  const padLeft = 52;
  const padRight = 22;
  const padTop = 20;
  const padBottom = 34;

  const geometry = useMemo(() => {
    if (points.length === 0) return null;
    const values = points.map((p) => p.value);
    let minVal = Math.min(...values);
    let maxVal = Math.max(...values);
    if (minVal === maxVal) {
      const pad = Math.max(1, Math.abs(minVal) * 0.08);
      minVal -= pad;
      maxVal += pad;
    } else {
      const range = maxVal - minVal;
      minVal -= range * 0.14;
      maxVal += range * 0.14;
    }

    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? padLeft + innerW / 2
          : padLeft + (idx / (points.length - 1)) * innerW;
      const y = padTop + (1 - (p.value - minVal) / (maxVal - minVal)) * innerH;
      return { x, y, point: p };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const baselineY = padTop + innerH;
    const areaPath =
      coords.length === 1
        ? ''
        : `${linePath} L ${coords[coords.length - 1]!.x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0]!.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    const yTicks = [0, 0.5, 1].map((ratio) => {
      const val = maxVal - ratio * (maxVal - minVal);
      const y = padTop + ratio * innerH;
      return { val, y };
    });

    return { coords, linePath, areaPath, yTicks, baselineY, innerW };
  }, [points, height]);

  const activePoint =
    geometry && hoverIdx !== null && geometry.coords[hoverIdx]
      ? geometry.coords[hoverIdx]
      : geometry?.coords[geometry.coords.length - 1] ?? null;

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!geometry || geometry.coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    let nearestIdx = 0;
    let bestDist = Infinity;
    geometry.coords.forEach((c, idx) => {
      const dist = Math.abs(c.x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = idx;
      }
    });
    setHoverIdx(nearestIdx);
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle && <p className="card-subtitle">{subtitle}</p>}
        </div>
        {activePoint && (
          <div style={{ textAlign: 'right' }}>
            <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 700, color: accentColor }}>
              {activePoint.point.value.toFixed(1)} {unitLabel}
            </div>
            <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {activePoint.point.label}
              {activePoint.point.sublabel ? ` · ${activePoint.point.sublabel}` : ''}
            </div>
          </div>
        )}
      </div>

      <div className="chart-frame">
        {!geometry ? (
          <div className="chart-empty">{emptyMessage}</div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="chart-svg"
            role="img"
            aria-label={`${title} progress chart`}
            onPointerMove={handlePointer}
            onPointerLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accentColor} stopOpacity="0.1" />
                <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {geometry.yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  stroke="rgba(21,25,29,0.1)"
                  strokeDasharray="4 4"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  fill="#5A636B"
                  fontSize="11"
                  fontFamily="Archivo Variable, sans-serif" fontStretch="78%"
                >
                  {tick.val.toFixed(0)}
                </text>
              </g>
            ))}

            {geometry.areaPath && (
              <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
            )}

            {geometry.coords.length > 1 && (
              <path
                d={geometry.linePath}
                fill="none"
                stroke={accentColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {activePoint && (
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={geometry.baselineY}
                stroke="rgba(21,25,29,0.28)"
                strokeDasharray="3 3"
              />
            )}

            {geometry.coords.map((c, idx) => {
              const isSelected = activePoint?.point === c.point;
              return (
                <circle
                  key={`${c.point.label}-${idx}`}
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 5.5 : 3.2}
                  fill={isSelected ? accentColor : '#FFFFFF'}
                  stroke={accentColor}
                  strokeWidth={isSelected ? 2.5 : 2}
                />
              );
            })}

            {/* X-axis first, middle, last labels */}
            {(() => {
              const idxs = new Set<number>([0, geometry.coords.length - 1]);
              if (geometry.coords.length >= 5) {
                idxs.add(Math.floor((geometry.coords.length - 1) / 2));
              }
              return Array.from(idxs).map((idx) => {
                const c = geometry.coords[idx]!;
                return (
                  <text
                    key={`x-${idx}`}
                    x={c.x}
                    y={height - 10}
                    textAnchor={
                      idx === 0
                        ? 'start'
                        : idx === geometry.coords.length - 1
                          ? 'end'
                          : 'middle'
                    }
                    fill="#5A636B"
                    fontSize="11"
                    fontFamily="Archivo Variable, sans-serif" fontStretch="78%"
                  >
                    {c.point.label}
                  </text>
                );
              });
            })()}
          </svg>
        )}
      </div>
    </div>
  );
};

export function buildWeightChartPoints(
  weights: { recordedDate: string; weightKg: number; note?: string }[],
  unitSystem: UnitSystem
): ChartPoint[] {
  return [...weights]
    .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
    .map((entry) => ({
      label: entry.recordedDate,
      value: kgToDisplayWeight(entry.weightKg, unitSystem),
      sublabel: entry.note ? entry.note.slice(0, 28) : undefined,
    }));
}

export function buildVolumeChartPoints(
  workouts: { workoutDate: string; exercise: string; sets: number; reps: number; weightKg: number }[],
  unitSystem: UnitSystem,
  exerciseFilter: string
): { points: ChartPoint[]; unit: string } {
  const unit = weightUnitLabel(unitSystem);
  const filtered =
    exerciseFilter === '__ALL__'
      ? workouts
      : workouts.filter((w) => w.exercise === exerciseFilter);

  const byDate = new Map<string, { volume: number; maxWeight: number; count: number }>();

  for (const w of filtered) {
    const displayW = kgToDisplayWeight(w.weightKg, unitSystem);
    const vol = w.sets * w.reps * displayW;
    const prev = byDate.get(w.workoutDate) ?? { volume: 0, maxWeight: 0, count: 0 };
    byDate.set(w.workoutDate, {
      volume: prev.volume + vol,
      maxWeight: Math.max(prev.maxWeight, displayW),
      count: prev.count + 1,
    });
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const points: ChartPoint[] = sortedDates.map((d) => {
    const agg = byDate.get(d)!;
    return {
      label: d,
      value: exerciseFilter === '__ALL__' ? Math.round(agg.volume) : agg.maxWeight,
      sublabel:
        exerciseFilter === '__ALL__'
          ? `${agg.count} ${agg.count === 1 ? 'set group' : 'entries'}`
          : `Vol ${Math.round(agg.volume).toLocaleString()} ${unit}`,
    };
  });

  return { points, unit };
}
