import { z } from 'zod';
import { normalizeTextInput } from './escape.ts';
import { displayWeightToKg, feetAndInchesToCm } from '../../shared/units.ts';
import type { UnitSystem } from '../../shared/types.ts';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const USER_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/;

export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number.parseInt(yStr!, 10);
  const month = Number.parseInt(mStr!, 10);
  const day = Number.parseInt(dStr!, 10);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const dateStringSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, 'Must be a valid calendar date in YYYY-MM-DD format');

const userIdSchema = z
  .string()
  .trim()
  .regex(
    USER_ID_REGEX,
    'User ID must be 3–32 characters, start with a letter or digit, and use only letters, digits, ., _, or -'
  );

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .refine(
    (pw) => /[a-zA-Z]/.test(pw) && /[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(pw),
    'Password must include at least one letter and one number or symbol'
  );

export const unitSystemSchema = z.enum(['metric', 'imperial']);

export const registerSchema = z
  .object({
    userId: userIdSchema,
    password: passwordSchema,
    unitSystem: unitSystemSchema.default('metric'),
    timezone: z
      .string()
      .trim()
      .refine(isValidIanaTimezone, 'Invalid IANA timezone')
      .optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    userId: z.string().trim().min(1, 'User ID is required').max(64),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const workoutInputSchema = z
  .object({
    workoutDate: dateStringSchema,
    exercise: z
      .string()
      .transform((v) => normalizeTextInput(v))
      .pipe(
        z
          .string()
          .min(1, 'Exercise name is required')
          .max(120, 'Exercise name must be 120 characters or fewer')
      ),
    sets: z.number().int('Sets must be a whole number').min(1).max(100),
    reps: z.number().int('Reps must be a whole number').min(1).max(1000),
    weight: z.number().finite().min(0, 'Weight cannot be negative').max(4500),
    inputUnit: unitSystemSchema.optional(),
    notes: z
      .string()
      .transform((v) => normalizeTextInput(v, true))
      .pipe(z.string().max(500, 'Notes must be 500 characters or fewer'))
      .default(''),
  })
  .strict();

export function normalizeWorkoutWeightKg(
  weight: number,
  unit: UnitSystem
): { ok: true; weightKg: number } | { ok: false; message: string } {
  const weightKg = displayWeightToKg(weight, unit);
  if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 2000) {
    return {
      ok: false,
      message:
        unit === 'imperial'
          ? 'Weight must be between 0 and 4409 lbs'
          : 'Weight must be between 0 and 2000 kg',
    };
  }
  return { ok: true, weightKg };
}

export const weightEntrySchema = z
  .object({
    recordedDate: dateStringSchema,
    weight: z.number().finite().positive('Body weight must be positive').max(1200),
    inputUnit: unitSystemSchema.optional(),
    note: z
      .string()
      .transform((v) => normalizeTextInput(v))
      .pipe(z.string().max(255, 'Note must be 255 characters or fewer'))
      .default(''),
  })
  .strict();

export function normalizeBodyWeightKg(
  weight: number,
  unit: UnitSystem
): { ok: true; weightKg: number } | { ok: false; message: string } {
  const weightKg = displayWeightToKg(weight, unit);
  if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 500) {
    return {
      ok: false,
      message:
        unit === 'imperial'
          ? 'Body weight must be between 44.1 and 1102.3 lbs'
          : 'Body weight must be between 20 and 500 kg',
    };
  }
  return { ok: true, weightKg };
}

export const heightEntrySchema = z
  .object({
    recordedDate: dateStringSchema,
    heightCm: z.number().finite().min(50).max(300).optional(),
    feet: z.number().int().min(1).max(9).optional(),
    inches: z.number().finite().min(0).max(11.99).optional(),
    inputUnit: unitSystemSchema.optional(),
    note: z
      .string()
      .transform((v) => normalizeTextInput(v))
      .pipe(z.string().max(255, 'Note must be 255 characters or fewer'))
      .default(''),
  })
  .strict();

export function normalizeHeightCm(
  input: z.infer<typeof heightEntrySchema>,
  userUnit: UnitSystem
): { ok: true; heightCm: number } | { ok: false; message: string } {
  const unit = input.inputUnit ?? userUnit;
  let cm: number | null = null;

  if (unit === 'imperial' && input.feet !== undefined) {
    const inches = input.inches ?? 0;
    cm = feetAndInchesToCm(input.feet, inches);
  } else if (input.heightCm !== undefined) {
    cm = Math.round((input.heightCm + Number.EPSILON) * 100) / 100;
  }

  if (cm === null || !Number.isFinite(cm) || cm < 50 || cm > 300) {
    return {
      ok: false,
      message:
        unit === 'imperial'
          ? 'Height must be equivalent to 50–300 cm (approx. 1 ft 8 in to 9 ft 10 in)'
          : 'Height must be between 50 and 300 cm',
    };
  }
  return { ok: true, heightCm: cm };
}

export const reminderSettingsSchema = z
  .object({
    enabled: z.boolean(),
    reminderTime: z.string().regex(TIME_REGEX, 'Reminder time must be HH:MM in 24-hour format'),
    timezone: z.string().trim().refine(isValidIanaTimezone, 'Invalid IANA timezone'),
  })
  .strict();

export const snoozeSchema = z
  .object({
    action: z.enum(['snooze', 'resume']).default('snooze'),
    minutes: z.number().int().min(5).max(1440).optional(),
    untilTomorrow: z.boolean().optional(),
    target: z.enum(['all', 'weight', 'height']).default('all'),
  })
  .strict();

export const updateUnitsSchema = z
  .object({
    unitSystem: unitSystemSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordSchema,
  })
  .strict();

export const pushSubscriptionSchema = z
  .object({
    endpoint: z
      .string()
      .trim()
      .min(1)
      .max(1024)
      .refine((urlStr) => {
        try {
          const u = new URL(urlStr);
          return u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost');
        } catch {
          return false;
        }
      }, 'Push endpoint must be a valid HTTPS URL'),
    keys: z
      .object({
        p256dh: z.string().trim().min(10).max(255),
        auth: z.string().trim().min(6).max(255),
      })
      .strict(),
  })
  .strict();

export const pushUnsubscribeSchema = z
  .object({
    endpoint: z.string().trim().min(1).max(1024).optional(),
  })
  .strict();

export function parsePositiveIntId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}
