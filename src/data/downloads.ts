/**
 * Audio of online texts, kept on the device so it plays without a connection.
 *
 * A learner downloads one reciter at a time from the player. The files live in
 * IndexedDB; screens read what is there, and what is on its way, with
 * `useDownloads()`. Files are named by their storage path, see `uploadAudio`
 * in cms/api.ts: "<text>/<reciter>-<time of upload>.<ext>".
 */
import { useSyncExternalStore } from 'react';
import { fileStore } from './fileStore';
import { storageUrl } from './supabase';

const PREFIX = 'online-audio/';

interface Downloads {
  /** Bytes per downloaded file. */
  sizes: Record<string, number>;
  /** Files being downloaded: 0 to 1. */
  active: Record<string, number>;
}

let downloads: Downloads = { sizes: {}, active: {} };
const aborters = new Map<string, AbortController>();
const listeners = new Set<() => void>();

function set(patch: Partial<Downloads>) {
  downloads = { ...downloads, ...patch };
  listeners.forEach((l) => l());
}

function without(record: Record<string, number>, key: string) {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export function useDownloads(): Downloads {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => downloads);
}

/** Finds out what is already on the device. */
export async function loadDownloads() {
  const sizes: Record<string, number> = {};
  for (const key of await fileStore.keys(PREFIX)) {
    sizes[key.slice(PREFIX.length)] = (await fileStore.get(key))?.size ?? 0;
  }
  set({ sizes });
}

export function downloadedAudio(path: string) {
  return fileStore.get(PREFIX + path);
}

/** Downloads one recording. Throws if it fails; cancelling is not a failure. */
export async function download(path: string) {
  if (aborters.has(path) || path in downloads.sizes) return;
  const aborter = new AbortController();
  aborters.set(path, aborter);
  set({ active: { ...downloads.active, [path]: 0 } });
  try {
    const response = await fetch(storageUrl(path), { signal: aborter.signal });
    if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}).`);
    const total = Number(response.headers.get('content-length')) || 0;
    const parts: BlobPart[] = [];
    let received = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      const before = received;
      received += value.length;
      // One screen update per percent is plenty.
      if (total && Math.floor((received / total) * 100) > Math.floor((before / total) * 100)) {
        set({ active: { ...downloads.active, [path]: Math.min(1, received / total) } });
      }
    }
    const blob = new Blob(parts, { type: response.headers.get('content-type') ?? 'audio/mpeg' });
    aborter.signal.throwIfAborted();
    await fileStore.put(PREFIX + path, blob);
    set({ sizes: { ...downloads.sizes, [path]: blob.size } });
    navigator.storage?.persist?.(); // ask the browser not to clear it when space runs low
  } catch (e) {
    if (!aborter.signal.aborted) throw e;
  } finally {
    aborters.delete(path);
    set({ active: without(downloads.active, path) });
  }
}

export function cancelDownload(path: string) {
  aborters.get(path)?.abort();
}

export async function removeDownload(path: string) {
  await fileStore.remove(PREFIX + path);
  set({ sizes: without(downloads.sizes, path) });
}

export async function removeAllDownloads() {
  aborters.forEach((a) => a.abort());
  await fileStore.removePrefix(PREFIX);
  set({ sizes: {} });
}

/**
 * After the list of texts changed: when a downloaded recording was replaced in
 * the CMS, downloads the new one, and deletes files no text uses any more.
 * If that fails, the old file stays, so it is tried again next time.
 */
export async function updateDownloads(currentPaths: string[]) {
  const reciterOf = (path: string) => path.replace(/-\d+\.\w+$/, '');
  for (const old of Object.keys(downloads.sizes).filter((p) => !currentPaths.includes(p))) {
    const replacement = currentPaths.find((p) => reciterOf(p) === reciterOf(old));
    try {
      if (replacement) await download(replacement);
      if (!replacement || replacement in downloads.sizes) await removeDownload(old);
    } catch {
      // Offline or out of space: try again at the next check.
    }
  }
}

export const formatMb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
