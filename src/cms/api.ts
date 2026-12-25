/** Every Supabase call the CMS makes, in one place. */
import { AUDIO_BUCKET, supabase } from '../data/supabase';
import { toPublished, type Draft } from './validate';

const db = () => {
  if (!supabase) throw new Error('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  return supabase;
};

export interface TextRow {
  id: string;
  draft: Draft;
  updated_at: string;
  published: { version: number; published_at: string; content: unknown } | null;
}

export async function isEditor(): Promise<boolean> {
  const { data, error } = await db().rpc('is_editor');
  if (error) throw error;
  return data === true;
}

export async function listTexts(): Promise<TextRow[]> {
  const { data, error } = await db()
    .from('texts')
    .select('id, draft, updated_at, published:published_texts(version, published_at, content)')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return data as unknown as TextRow[];
}

export async function getText(id: string): Promise<TextRow | null> {
  const rows = await listTexts();
  return rows.find((r) => r.id === id) ?? null;
}

/** Saves a new text. Unlike saveDraft, it never replaces one with the same address. */
export async function createDraft(draft: Draft) {
  const { error } = await db().from('texts').insert({ id: draft.id, draft });
  if (error?.code === '23505') {
    throw new Error(`There is already a text at the address "${draft.id}". Open it under Texts, or give this one another English title.`);
  }
  if (error) throw error;
}

export async function saveDraft(draft: Draft) {
  const { error } = await db().from('texts').upsert({ id: draft.id, draft, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** Makes a saved draft what learners download. Returns the new version number. */
export async function publish(draft: Draft, currentVersion: number): Promise<number> {
  const version = currentVersion + 1;
  const { error } = await db().from('published_texts').upsert({
    id: draft.id, version, content: toPublished(draft), published_at: new Date().toISOString(),
  });
  if (error) throw error;
  return version;
}

export async function deleteText(id: string) {
  const { error } = await db().from('texts').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Uploads a recording. Every upload gets a new name, so apps that still have
 * the previously published version keep working until they update.
 */
export async function uploadAudio(textId: string, reciterId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp3';
  const path = `${textId}/${reciterId}-${Date.now()}.${ext}`;
  const { error } = await db().storage.from(AUDIO_BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

export interface TextRequest {
  id: number;
  title: string;
  note: string | null;
  contact: string | null;
  created_at: string;
  handled: boolean;
}

export async function listRequests(): Promise<TextRequest[]> {
  const { data, error } = await db().from('text_requests').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function setHandled(id: number, handled: boolean) {
  const { error } = await db().from('text_requests').update({ handled }).eq('id', id);
  if (error) throw error;
}
