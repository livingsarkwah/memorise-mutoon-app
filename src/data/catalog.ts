/**
 * The list of texts the learner can open, from three places:
 *
 *   bundled   public/texts/, shipped inside the app
 *   imported  zips the learner added, kept in IndexedDB
 *   online    published from the CMS to Supabase; the last copy is kept in
 *             IndexedDB so the list still works offline
 *
 * An online text replaces a bundled one with the same id, so a sample can
 * later be updated from the CMS without shipping a new app.
 *
 * Screens read it with `useCatalog()`; `refreshOnline()` checks for new texts.
 */
import { useSyncExternalStore } from 'react';
import { getState } from '../state/store';
import { downloadedAudio, loadDownloads, updateDownloads } from './downloads';
import { fileStore } from './fileStore';
import { storageUrl, supabase } from './supabase';
import type { Reciter, TextPackage } from './types';

const BUNDLED = './texts/';
const ONLINE_CACHE_KEY = 'online/catalog.json';

export type OnlineStatus = 'off' | 'checking' | 'up-to-date' | 'updated' | 'offline';

interface Catalog {
  texts: TextPackage[] | null; // null while loading
  error: string | null;
  online: OnlineStatus;
}

let catalog: Catalog = { texts: null, error: null, online: supabase ? 'checking' : 'off' };
let local: TextPackage[] = [];
let online: TextPackage[] = [];
const listeners = new Set<() => void>();

function set(patch: Partial<Catalog>) {
  catalog = { ...catalog, ...patch };
  listeners.forEach((l) => l());
}

function combine() {
  const onlineIds = new Set(online.map((t) => t.id));
  set({ texts: [...local.filter((t) => !onlineIds.has(t.id)), ...online] });
}

/** Loads what is on the device. Call again after importing a zip. */
export async function loadLocal() {
  try {
    const index: { texts: string[] } = await fetch(BUNDLED + 'index.json').then((r) => r.json());
    const bundled: TextPackage[] = await Promise.all(
      index.texts.map((id) => fetch(`${BUNDLED}${id}/content.json`).then((r) => r.json())),
    );
    const imported = await Promise.all(getState().importedTextIds.map(loadImported));
    local = [
      ...bundled.map((t) => ({ ...t, source: 'bundled' as const })),
      ...imported.filter((t): t is TextPackage => !!t).map((t) => ({ ...t, source: 'imported' as const })),
    ];
    const cached = await fileStore.get(ONLINE_CACHE_KEY);
    if (cached && !online.length) online = JSON.parse(await cached.text());
    await loadDownloads();
    combine();
  } catch (e) {
    set({ error: String(e) });
  }
}

async function loadImported(id: string): Promise<TextPackage | null> {
  const blob = await fileStore.get(`${id}/content.json`);
  return blob ? JSON.parse(await blob.text()) : null;
}

/** Downloads the published texts from Supabase. */
export async function refreshOnline() {
  if (!supabase) return;
  set({ online: 'checking' });
  const { data, error } = await supabase.from('published_texts').select('id, version, content, published_at');
  if (error) {
    set({ online: 'offline' });
    return;
  }
  const hadList = online.length > 0;
  const before = JSON.stringify(online.map((t) => [t.id, t.version]));
  online = data.map((row) => ({
    ...(row.content as TextPackage),
    id: row.id,
    version: row.version,
    publishedAt: row.published_at,
    source: 'online' as const,
  }));
  await fileStore.put(ONLINE_CACHE_KEY, new Blob([JSON.stringify(online)]));
  combine();
  updateDownloads(online.flatMap((t) => t.reciters.map((r) => r.audio)).filter((a) => a !== null));
  const changed = before !== JSON.stringify(online.map((t) => [t.id, t.version]));
  set({ online: hadList && changed ? 'updated' : 'up-to-date' });
}

export function useCatalog(): Catalog {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => catalog);
}

/** Shown with a "New" badge for 30 days after it is published, until started. */
export function isNew(text: TextPackage) {
  if (getState().progress[text.id]) return false;
  if (text.publishedAt) return Date.now() - Date.parse(text.publishedAt) < 30 * 24 * 3600 * 1000;
  return !!text.isNew;
}

/**
 * A URL the <audio> element can play, or null for a silent sample.
 * Imported and downloaded audio is a Blob, so it gets a temporary object URL.
 */
export async function audioUrl(text: TextPackage, reciter: Reciter) {
  if (!reciter.audio) return null;
  if (text.source === 'online') {
    const blob = await downloadedAudio(reciter.audio);
    return blob ? URL.createObjectURL(blob) : storageUrl(reciter.audio);
  }
  if (text.source === 'imported') {
    const blob = await fileStore.get(`${text.id}/${reciter.audio}`);
    return blob ? URL.createObjectURL(blob) : null;
  }
  return `${BUNDLED}${text.id}/${reciter.audio}`;
}
