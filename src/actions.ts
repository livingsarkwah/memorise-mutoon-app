/** User actions used from more than one screen. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { CONTACT_EMAIL } from './config';
import { loadLocal, refreshOnline } from './data/catalog';
import { removeAllDownloads } from './data/downloads';
import { fileStore } from './data/fileStore';
import { importZip } from './data/importZip';
import type { TextPackage } from './data/types';
import { clearText, defaultState, EVERYTHING, update } from './state/store';

/** Opens the file picker and imports the chosen .zip. */
export function pickAndImportZip() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,application/zip';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await importZip(file);
      update((s) => ({
        ...s,
        importedTextIds: s.importedTextIds.includes(text.id) ? [...s.importedTextIds] : [...s.importedTextIds, text.id],
      }));
      await loadLocal();
      alert(`Added “${text.title}”.`);
    } catch (e) {
      alert(`Couldn't import that file. ${e instanceof Error ? e.message : ''}`);
    }
  };
  input.click();
}

/** An example of what "Import a zip" expects (made by scripts/make-sample.mjs). */
const SAMPLE_ZIP = 'memorise-sample.zip';
const nativeSample = Capacitor.getPlatform() === 'android' ? registerPlugin<{ save(): Promise<void> }>('SampleZip') : null;

/** Android asks where to save it (SampleZipPlugin.java); a browser just downloads it. */
export async function saveSampleZip() {
  if (nativeSample) {
    await nativeSample.save().catch(() => alert("Couldn't save the file. Try another folder."));
    return;
  }
  const link = document.createElement('a');
  link.href = `./${SAMPLE_ZIP}`;
  link.download = SAMPLE_ZIP;
  link.click();
}

export function emailLink(subject: string) {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

export function clearTextProgress(text: TextPackage) {
  if (confirm(`Clear your progress in “${text.title}”? This cannot be undone.`)) clearText(text.id);
}

export async function removeImportedText(text: TextPackage) {
  if (!confirm(`Remove “${text.title}” and your progress in it from this device? To get it back, import the zip again.`)) return;
  clearText(text.id);
  update((s) => ({ ...s, importedTextIds: s.importedTextIds.filter((id) => id !== text.id) }));
  await fileStore.removePrefix(`${text.id}/`);
  await loadLocal();
}

/** Resolves to false when the learner changes their mind. */
export async function clearAllProgress() {
  if (!confirm('Clear all progress, streaks, imported texts and downloaded audio? This cannot be undone.')) return false;
  await removeAllDownloads();
  await fileStore.clear();
  update((s) => ({ ...defaultState, name: s.name, settings: s.settings, cleared: { [EVERYTHING]: Date.now() } }));
  await loadLocal();
  // The saved copy of the online texts went too; fetch it again for offline use.
  await refreshOnline();
  return true;
}
