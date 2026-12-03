export type UnitSystem = 'metric' | 'imperial';

export interface UserProfile {
  id: number;
  userId: string;
  unitSystem: UnitSystem;
  createdAt: string;
}

export interface WorkoutEntry {
  id: number;
  workoutDate: string; // YYYY-MM-DD
  exercise: string;
  sets: number;
  reps: number;
  weightKg: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeightEntry {
  id: number;
  recordedDate: string; // YYYY-MM-DD
  weightKg: number;
  note: string;
  createdAt: string;
}

export interface HeightEntry {
  id: number;
  recordedDate: string; // YYYY-MM-DD
  heightCm: number;
  note: string;
  createdAt: string;
}

export interface ReminderSettings {
  enabled: boolean;
  reminderTime: string; // HH:MM
  timezone: string;
  snoozedUntil: string | null;
  heightSnoozedUntil: string | null;
  lastWeightNotifiedDate: string | null;
  lastHeightNotifiedDate: string | null;
  loggedWeightToday: boolean;
  lastHeightDate: string | null;
  nextHeightDueDate: string | null;
  heightPromptDue: boolean;
}

export type NotificationType = 'weight_reminder' | 'height_monthly_prompt' | 'system';

export interface NotificationItem {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  actionPath: string;
  triggerDate: string | null;
  isRead: boolean;
  pushSent: boolean;
  createdAt: string;
}

export interface BootstrapPayload {
  authenticated: boolean;
  csrfToken: string;
  pushConfigured: boolean;
  vapidPublicKey: string | null;
  user: UserProfile | null;
  workouts: WorkoutEntry[];
  weights: WeightEntry[];
  heights: HeightEntry[];
  reminderSettings: ReminderSettings | null;
  notifications: NotificationItem[];
  pushSubscriptionCount: number;
}
