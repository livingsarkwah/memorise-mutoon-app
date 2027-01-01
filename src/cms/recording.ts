/** The uploaded recording of a reciter: downloaded once, then used to play, draw and align it. */
import { storageUrl } from '../data/supabase';
import { measureLoudness } from './align';

interface Recording {
  path: string;
  file: Promise<Blob>;
  loudness?: Promise<number[]>;
}

// The last recording used, so fitting it again or drawing it is instant.
let last: Recording | null = null;

function recording(path: string): Recording {
  if (last?.path === path) return last;
  const mine: Recording = { path, file: download(path) };
  last = mine;
  // Don't keep a failure: the next call tries again.
  mine.file.catch(() => { if (last === mine) last = null; });
  return mine;
}

async function download(path: string) {
  const response = await fetch(storageUrl(path));
  if (!response.ok) throw new Error(`Couldn't load the audio (${response.status}).`);
  return response.blob();
}

/** The whole file. Playing it from memory can't be interrupted by the connection. */
export const fileOf = (path: string) => recording(path).file;

/** Its loudness in dB, one value per FRAME_SECONDS. */
export function loudnessOf(path: string): Promise<number[]> {
  const mine = recording(path);
  mine.loudness ??= mine.file.then(measureLoudness);
  return mine.loudness;
}
