/**
 * The Supabase client, or null when the app is built without Supabase
 * settings. Every online feature checks for null and hides itself, so the
 * app still works fully offline without a backend.
 *
 * Settings come from .env.local (see .env.example):
 *   VITE_SUPABASE_URL=https://<project>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<the project's "anon public" key>
 * The anon key is meant to be public; the database rules in
 * supabase/schema.sql decide what it can do.
 */
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // We sign in with a code typed into the app, not a link, and our
        // routes live in the URL hash, so don't read sessions from the URL.
        detectSessionInUrl: false,
      },
    })
  : null;

export const AUDIO_BUCKET = 'text-files';

/** Public URL of a file uploaded through the CMS. */
export function storageUrl(path: string) {
  return supabase!.storage.from(AUDIO_BUCKET).getPublicUrl(path).data.publicUrl;
}
