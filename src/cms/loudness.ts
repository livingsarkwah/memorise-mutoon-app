import { storageUrl } from '../data/supabase';
import { measureLoudness } from './align';

// The last recording measured, so fitting it again or drawing it is instant.
let last: { path: string; loudness: Promise<number[]> } | null = null;

/** The loudness of an uploaded recording, in dB, one value per FRAME_SECONDS. */
export function loudnessOf(path: string): Promise<number[]> {
  if (last?.path !== path) {
    const loudness = load(path);
    last = { path, loudness };
    // Don't keep a failure: the next call tries again.
    loudness.catch(() => { if (last?.loudness === loudness) last = null; });
  }
  return last.loudness;
}

async function load(path: string) {
  const response = await fetch(storageUrl(path));
  if (!response.ok) throw new Error(`Couldn't load the audio (${response.status}).`);
  return measureLoudness(await response.blob());
}
