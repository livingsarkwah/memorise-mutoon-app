/**
 * Optional account: sign in with a code sent by email, and progress is
 * backed up to Supabase and shared between the learner's devices.
 *
 * What is synced (one row per learner in `user_progress`):
 *   name, progress per text, and listening time per device.
 * Settings stay per device (a tablet and a phone may want different sizes).
 *
 * Merging is simple and never loses work:
 *   - position in a text: the furthest verse reached on any device
 *   - learned verses: everything learned anywhere
 *   - listening: each device keeps its own minutes; stats add them up
 * except what the learner cleared: a copy that doesn't know about the latest
 * clear is older than it, so its progress is dropped.
 */
import { useSyncExternalStore } from 'react';
import { supabase } from '../data/supabase';
import { EVERYTHING, getState, subscribe, update, type AppState, type TextProgress } from './store';

interface RemoteData {
  name: string;
  progress: Record<string, TextProgress>;
  devices: Record<string, { listening: Record<string, number> }>;
  cleared?: Record<string, number>;
}

export type SyncStatus = 'signed-out' | 'syncing' | 'synced' | 'error';

interface Account {
  userId: string | null;
  email: string | null;
  status: SyncStatus;
  lastSynced: Date | null;
}

let account: Account = { userId: null, email: null, status: 'signed-out', lastSynced: null };
const listeners = new Set<() => void>();
function setAccount(patch: Partial<Account>) {
  account = { ...account, ...patch };
  listeners.forEach((l) => l());
}

export function useAccount(): Account {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => account);
}

/** A random id for this device, so its listening time is kept apart. */
function deviceId() {
  let id = localStorage.getItem('memorise-device-id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('memorise-device-id', id);
  }
  return id;
}

// ---- signing in ----

export async function sendCode(email: string) {
  const { error } = await supabase!.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

export async function verifyCode(email: string, code: string) {
  const { error } = await supabase!.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
}

export async function signOut() {
  await supabase!.auth.signOut();
}

/** Deletes the account and its synced progress. Progress on this device stays. */
export async function deleteAccount() {
  const { error } = await supabase!.rpc('delete_my_account');
  if (error) throw error;
  await supabase!.auth.signOut();
}

// ---- syncing ----

function mergeProgress(a: Record<string, TextProgress>, b: Record<string, TextProgress>) {
  const out = { ...a };
  for (const [id, p] of Object.entries(b)) {
    const mine = out[id];
    out[id] = mine
      ? {
          verse: Math.max(mine.verse, p.verse),
          reciterId: mine.reciterId ?? p.reciterId,
          learned: [...new Set([...mine.learned, ...p.learned])].sort((x, y) => x - y),
        }
      : p;
  }
  return out;
}

type Cleared = Record<string, number>;

function mergeCleared(a: Cleared, b: Cleared): Cleared {
  const out = { ...a };
  for (const [id, at] of Object.entries(b)) out[id] = Math.max(out[id] ?? 0, at);
  return out;
}

const clearedAt = (cleared: Cleared, id: string) => Math.max(cleared[id] ?? 0, cleared[EVERYTHING] ?? 0);

/** Drops progress saved by a copy that hasn't heard of the latest clear. */
function withoutCleared(progress: Record<string, TextProgress>, known: Cleared, latest: Cleared) {
  return Object.fromEntries(Object.entries(progress).filter(([id]) => clearedAt(known, id) >= clearedAt(latest, id)));
}

let running: Promise<void> | null = null;
let pushTimer: number | undefined;

/** Pulls the learner's row, merges it with this device, and saves the result both ways. */
export function syncNow(): Promise<void> {
  if (!supabase || !account.email) return Promise.resolve();
  // One sync at a time; a change during a sync is picked up by the next one.
  running ??= doSync().finally(() => (running = null));
  return running;
}

async function doSync() {
  setAccount({ status: 'syncing' });
  try {
    const { data: row, error } = await supabase!.from('user_progress').select('data').maybeSingle();
    if (error) throw error;
    const remote: RemoteData = row?.data ?? { name: '', progress: {}, devices: {} };
    const me = deviceId();
    const local = getState();

    const remoteCleared = remote.cleared ?? {};
    const cleared = mergeCleared(local.cleared, remoteCleared);
    const everything = cleared[EVERYTHING] ?? 0;
    const listening = (local.cleared[EVERYTHING] ?? 0) >= everything ? local.listening : {};
    const devices = (remoteCleared[EVERYTHING] ?? 0) >= everything ? remote.devices : {};

    const merged: RemoteData = {
      name: local.name || remote.name,
      progress: mergeProgress(
        withoutCleared(local.progress, local.cleared, cleared),
        withoutCleared(remote.progress, remoteCleared, cleared),
      ),
      devices: { ...devices, [me]: { listening } },
      cleared,
    };

    const others: Record<string, number> = {};
    for (const [id, d] of Object.entries(merged.devices)) {
      if (id === me) continue;
      for (const [day, s] of Object.entries(d.listening)) others[day] = (others[day] ?? 0) + s;
    }

    applyingRemote = true;
    update((s): AppState => ({ ...s, name: merged.name, progress: merged.progress, listening, cleared, otherDevicesListening: others }));
    applyingRemote = false;

    const { error: saveError } = await supabase!
      .from('user_progress')
      .upsert({ user_id: account.userId, data: merged, updated_at: new Date().toISOString() });
    if (saveError) throw saveError;
    setAccount({ status: 'synced', lastSynced: new Date() });
  } catch {
    applyingRemote = false;
    setAccount({ status: 'error' });
  }
}

let applyingRemote = false;

/** Starts watching the session and local changes. Call once at start-up. */
export function startSync() {
  if (!supabase) return;

  supabase.auth.onAuthStateChange((_event, session) => {
    const email = session?.user.email ?? null;
    if (email === account.email) return;
    setAccount({ email, userId: session?.user.id ?? null, status: email ? 'syncing' : 'signed-out' });
    // Run outside the auth callback: Supabase advises against awaiting calls inside it.
    if (email) setTimeout(syncNow, 0);
  });

  // Push local changes a few seconds after they happen.
  subscribe(() => {
    if (applyingRemote || !account.email) return;
    window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(syncNow, 5000);
  });

  // Pick up progress made on another device when coming back to the app.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow();
  });
}
