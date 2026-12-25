/** Streaks and listening totals, worked out from the listening time in the store. */
import type { AppState } from './store';

/** A day counts towards the streak after one minute of listening. */
const MIN_SECONDS_FOR_STREAK = 60;

/** Seconds listened per day on every device the learner uses. */
function listening(state: AppState): Record<string, number> {
  const all = { ...state.listening };
  for (const [day, s] of Object.entries(state.otherDevicesListening)) all[day] = (all[day] ?? 0) + s;
  return all;
}

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgo(n: number, from = new Date()): Date {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return d;
}

export function practicedOn(state: AppState, date: Date) {
  return (listening(state)[dayKey(date)] ?? 0) >= MIN_SECONDS_FOR_STREAK;
}

/** Days in a row up to today. Today still counts as "not broken" until it ends. */
export function currentStreak(state: AppState): number {
  let streak = 0;
  let i = practicedOn(state, new Date()) ? 0 : 1;
  while (practicedOn(state, daysAgo(i))) {
    streak++;
    i++;
  }
  return streak;
}

export function longestStreak(state: AppState): number {
  const all = listening(state);
  const days = Object.keys(all)
    .filter((k) => all[k] >= MIN_SECONDS_FOR_STREAK)
    .sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of days) {
    const date = new Date(k + 'T12:00:00');
    run = prev && dayKey(daysAgo(1, date)) === dayKey(prev) ? run + 1 : 1;
    best = Math.max(best, run);
    prev = date;
  }
  return best;
}

export interface Day {
  label: string; // "Mo"
  minutes: number;
  practiced: boolean;
  isToday: boolean;
}

/** The last 7 days, oldest first, ending today. */
export function lastSevenDays(state: AppState, weeksBack = 0): Day[] {
  const all = listening(state);
  return Array.from({ length: 7 }, (_, i) => {
    const date = daysAgo(6 - i + weeksBack * 7);
    return {
      label: date.toLocaleDateString('en', { weekday: 'short' }).slice(0, 2),
      minutes: Math.round((all[dayKey(date)] ?? 0) / 60),
      practiced: practicedOn(state, date),
      isToday: weeksBack === 0 && i === 6,
    };
  });
}

export function totalMinutes(days: Day[]) {
  return days.reduce((n, d) => n + d.minutes, 0);
}

export function allTimeSeconds(state: AppState) {
  return Object.values(listening(state)).reduce((n, s) => n + s, 0);
}

export function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m} min`;
}

export function addListening(state: AppState, seconds: number): AppState {
  const key = dayKey(new Date());
  return { ...state, listening: { ...state.listening, [key]: (state.listening[key] ?? 0) + seconds } };
}
