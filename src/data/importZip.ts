/**
 * Imports a text from a .zip file chosen by the user.
 *
 * The zip must hold a content.json (see types.ts) and the audio files its
 * reciters name, e.g.
 *   content.json
 *   ahmad.mp3
 */
import { unzip } from 'fflate';
import { fileStore } from './fileStore';
import type { TextPackage } from './types';

export async function importZip(file: File): Promise<TextPackage> {
  const zipped = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    unzip(zipped, (err, data) => (err ? reject(err) : resolve(data))),
  );

  // Accept zips that wrap everything in one folder, too.
  const byName = new Map<string, Uint8Array>();
  for (const [path, bytes] of Object.entries(files)) {
    if (!path.endsWith('/')) byName.set(path.split('/').pop()!, bytes);
  }

  const contentBytes = byName.get('content.json');
  if (!contentBytes) throw new Error('The zip has no content.json.');
  const text: TextPackage = JSON.parse(new TextDecoder().decode(contentBytes));
  if (!text.id || !text.title || !Array.isArray(text.sections) || !Array.isArray(text.reciters)) {
    throw new Error('content.json is missing id, title, sections or reciters.');
  }

  for (const reciter of text.reciters) {
    if (reciter.audio && !byName.has(reciter.audio)) {
      throw new Error(`The zip has no ${reciter.audio} for ${reciter.name}.`);
    }
  }

  await fileStore.removePrefix(`${text.id}/`);
  await fileStore.put(`${text.id}/content.json`, new Blob([contentBytes as BlobPart]));
  for (const reciter of text.reciters) {
    if (reciter.audio) {
      await fileStore.put(`${text.id}/${reciter.audio}`, new Blob([byName.get(reciter.audio)! as BlobPart]));
    }
  }
  return text;
}
