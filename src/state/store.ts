/**
 * All of the learner's data, saved on this device in localStorage.
 *
 * Read it in a component with `useAppState()`; change it with `update()`.
 * There is no account and no server: progress stays on the device.
 */
import { useSyncExternalStore } from 'react';

export interface Settings {
  speed: number; // playback rate, 0.75–1.5
  pauseSeconds: number; // silence after each segment, for the learner to repeat
  repeatVerse: number; // how many times each verse is played
  arabicSize: 'Normal' | 'Large' | 'Extra large';
  translation: boolean;
  appearance: 'System' | 'Light' | 'Dark';
  reminderOn: boolean;
  reminderTime: string; // "20:00"
  streakWarningOn: boolean;
}

/** The choices offered in the player and in Settings. */
export const SPEEDS = [0.75, 1, 1.25, 1.5];
export const REPEATS = [1, 2, 3, 5, 7];
export const PAUSES = [0, 1, 2, 3, 5];
export const formatSpeed = (v: number) => `${v.toFixed(2).replace(/0$/, '')}×`;

/** Verses the learner repeats as a group, numbered from 1, both ends included. */
export interface VerseRange {
  from: number;
  to: number;
  times: number; // or FOREVER
}
export const FOREVER = 0; // Infinity can't be saved as JSON
export const RANGE_TIMES = [1, 2, 3, 5, 7, 10, 20, FOREVER];

export interface TextProgress {
  verse: number; // where the learner is, 1-based
  reciterId?: string;
  learned: number[]; // verse numbers played through every repeat
}

export interface AppState {
  name: string;
  settings: Settings;
  progress: Record<string, TextProgress>;
  /** Seconds of audio heard ON THIS DEVICE per day, keyed "YYYY-MM-DD" (local time). */
  listening: Record<string, number>;
  /** The same, summed over the learner's other devices (filled in by sync.ts). */
  otherDevicesListening: Record<string, number>;
  /** The range being repeated in each text, on this device. */
  ranges: Record<string, VerseRange>;
  /**
   * When progress was cleared (ms), per text id or EVERYTHING. Sync needs it:
   * without it, the copy in the account would bring the old progress back.
   */
  cleared: Record<string, number>;
  lastTextId?: string;
  importedTextIds: string[];
}

/** The key in `cleared` for "Clear everything". */
export const EVERYTHING = '*';

const KEY = 'memorise-state-v1';

export const defaultState: AppState = {
  name: '',
  settings: {
    speed: 1,
    pauseSeconds: 2,
    repeatVerse: 3,
    arabicSize: 'Large',
    translation: true,
    appearance: 'System',
    reminderOn: false,
    reminderTime: '20:00',
    streakWarningOn: false,
  },
  progress: {},
  listening: {},
  otherDevicesListening: {},
  ranges: {},
  cleared: {},
  importedTextIds: [],
};

function load(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...defaultState, ...saved, settings: { ...defaultState.settings, ...saved.settings } };
  } catch {
    return defaultState;
  }
}

let state = load();
const listeners = new Set<() => void>();

export function getState() {
  return state;
}

/** Replaces the state with `fn(current)` and saves it. */
export function update(fn: (s: AppState) => AppState) {
  state = fn(state);
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function updateSettings(patch: Partial<Settings>) {
  update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function updateProgress(textId: string, patch: Partial<TextProgress>) {
  update((s) => {
    const current = s.progress[textId] ?? { verse: 1, learned: [] };
    return { ...s, lastTextId: textId, progress: { ...s.progress, [textId]: { ...current, ...patch } } };
  });
}

/** The range set for a text of `verseCount` verses, or null. A new version of the text may be shorter. */
export function rangeFor(s: AppState, textId: string, verseCount: number): VerseRange | null {
  const range = s.ranges[textId];
  return range && range.from <= verseCount ? { ...range, to: Math.min(range.to, verseCount) } : null;
}

export function setRange(textId: string, range: VerseRange | null) {
  update((s) => {
    const { [textId]: _old, ...ranges } = s.ranges;
    return { ...s, ranges: range ? { ...ranges, [textId]: range } : ranges };
  });
}

/** Forgets the place, learned verses and range of one text. Listening time stays. */
export function clearText(textId: string) {
  update((s) => {
    const { [textId]: _progress, ...progress } = s.progress;
    const { [textId]: _range, ...ranges } = s.ranges;
    return {
      ...s, progress, ranges,
      cleared: { ...s.cleared, [textId]: Date.now() },
      lastTextId: s.lastTextId === textId ? undefined : s.lastTextId,
    };
  });
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState);
}
