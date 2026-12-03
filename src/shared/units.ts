import type { UnitSystem } from './types.ts';

export const KG_TO_LBS = 2.20462262185;
export const LBS_TO_KG = 0.45359237;
export const CM_PER_INCH = 2.54;
export const INCHES_PER_FOOT = 12;

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function kgToDisplayWeight(weightKg: number, unitSystem: UnitSystem): number {
  if (unitSystem === 'imperial') {
    return roundTo(weightKg * KG_TO_LBS, 1);
  }
  return roundTo(weightKg, 1);
}

export function displayWeightToKg(value: number, unitSystem: UnitSystem): number {
  if (unitSystem === 'imperial') {
    return roundTo(value * LBS_TO_KG, 3);
  }
  return roundTo(value, 3);
}

export function formatWeight(weightKg: number, unitSystem: UnitSystem): string {
  const val = kgToDisplayWeight(weightKg, unitSystem);
  const label = unitSystem === 'imperial' ? 'lbs' : 'kg';
  return `${val.toFixed(1)} ${label}`;
}

export function cmToFeetAndInches(heightCm: number): { feet: number; inches: number; totalInches: number } {
  const totalInches = roundTo(heightCm / CM_PER_INCH, 1);
  let feet = Math.floor(totalInches / INCHES_PER_FOOT);
  let inches = roundTo(totalInches - feet * INCHES_PER_FOOT, 1);
  if (inches >= 12) {
    feet += 1;
    inches = roundTo(inches - 12, 1);
  }
  return { feet, inches, totalInches };
}

export function feetAndInchesToCm(feet: number, inches: number): number {
  const totalInches = feet * INCHES_PER_FOOT + inches;
  return roundTo(totalInches * CM_PER_INCH, 2);
}

export function formatHeight(heightCm: number, unitSystem: UnitSystem): string {
  if (unitSystem === 'imperial') {
    const { feet, inches } = cmToFeetAndInches(heightCm);
    const incStr = Number.isInteger(inches) ? String(inches) : inches.toFixed(1);
    return `${feet}' ${incStr}"`;
  }
  return `${roundTo(heightCm, 1).toFixed(1)} cm`;
}

export function calculateBmi(weightKg: number, heightCm: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || heightCm <= 0) {
    return null;
  }
  const heightMeters = heightCm / 100;
  return roundTo(weightKg / (heightMeters * heightMeters), 1);
}

export function weightUnitLabel(unitSystem: UnitSystem): 'kg' | 'lbs' {
  return unitSystem === 'imperial' ? 'lbs' : 'kg';
}

export function formatLocalDateYmd(dt: Date = new Date()): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalDateDaysAgo(days: number, from: Date = new Date()): string {
  const copy = new Date(from.getTime());
  copy.setDate(copy.getDate() - days);
  return formatLocalDateYmd(copy);
}
