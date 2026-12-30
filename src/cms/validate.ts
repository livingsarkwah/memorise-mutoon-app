/**
 * Reading and checking the files editors upload in the CMS.
 * Each function returns plain data or throws an Error with a readable message.
 */
import { flattenVerses, headingOf, slotsWithoutHeadings, withHeadingTimes } from '../data/flatten';
import type { Pins } from './align';
import type { Heading, Reciter, Section, Segment, TextPackage } from '../data/types';

/** A reciter as the CMS keeps it: the learner fields plus details about the uploaded files. */
export interface DraftReciter extends Reciter {
  files?: {
    audioName?: string;
    audioBytes?: number;
    audioSeconds?: number;
    alignmentName?: string;
    wordingName?: string;
    /** Automatic alignment: segment indexes still to check, and times set by hand. */
    unsure?: number[];
    pins?: Pins;
  };
}

export interface Draft extends Omit<TextPackage, 'reciters' | 'source' | 'version' | 'publishedAt'> {
  reciters: DraftReciter[];
  contentFileName?: string;
}

export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

/**
 * Base wording: a content.json with "sections" (a whole package works too).
 *   { "sections": [ { "title": "…", "verses": [ { "segments": [ { "ar": "…", "en": "…" } ] } ] } ] }
 * A section can also have a "heading" that is read before its verses: { "id": "h2", "text": "…" }
 */
export function parseSections(json: unknown): Section[] {
  const sections = Array.isArray(json) ? json : (json as { sections?: unknown })?.sections;
  if (!Array.isArray(sections) || sections.length === 0) throw new Error('No "sections" list found.');
  return sections.map((s, i) => {
    const where = `Section ${i + 1}`;
    if (typeof s?.title !== 'string' || !s.title.trim()) throw new Error(`${where} has no title.`);
    if (!Array.isArray(s.verses) || s.verses.length === 0) throw new Error(`${where} has no verses.`);
    return {
      title: s.title,
      ...(s.titleAr ? { titleAr: String(s.titleAr) } : {}),
      ...(s.heading ? { heading: parseHeading(s.heading, where) } : {}),
      verses: s.verses.map((v: { segments?: unknown }, j: number) => ({
        segments: parseSegments(v?.segments, `${where}, verse ${j + 1}`),
      })),
    };
  });
}

function parseHeading(heading: { id?: unknown; text?: unknown }, where: string): Heading {
  if (typeof heading.text !== 'string' || !heading.text.trim()) throw new Error(`${where} has a heading without Arabic text ("text").`);
  return { ...(heading.id ? { id: String(heading.id) } : {}), text: heading.text };
}

function parseSegments(list: unknown, where: string): Segment[] {
  if (!Array.isArray(list) || list.length === 0) throw new Error(`${where} has no segments.`);
  return list.map((seg, k) => {
    if (typeof seg?.ar !== 'string' || !seg.ar.trim()) throw new Error(`${where}, segment ${k + 1} has no Arabic text ("ar").`);
    return seg.en ? { ar: seg.ar, en: String(seg.en) } : { ar: seg.ar };
  });
}

/**
 * Alignment: start and end time (seconds) of every segment, in order. Accepts
 *   [[0, 3.2], [3.2, 6.8], …]   or   { "segments": [ … ] }   or   [{ "start": 0, "end": 3.2 }, …]
 * A null entry means "not timed".
 */
export function parseAlignment(json: unknown): ([number, number] | null)[] {
  const list = Array.isArray(json) ? json : (json as { segments?: unknown })?.segments;
  if (!Array.isArray(list)) throw new Error('Expected a list of [start, end] times.');
  return list.map((t, i) => {
    if (t === null) return null;
    const [start, end] = Array.isArray(t) ? t : [t?.start, t?.end];
    if (typeof start !== 'number' || typeof end !== 'number' || end < start) {
      throw new Error(`Time ${i + 1} is not a valid [start, end] pair.`);
    }
    return [start, end];
  });
}

/**
 * A reciter's own wording: the same layout as the base wording. Only the
 * verses that differ are kept. Each verse must keep its number of segments,
 * so the alignment still lines up. Section headings always use the base wording.
 */
export function wordingDifferences(base: Section[], theirs: Section[]): Record<string, Segment[]> {
  const a = flattenVerses({ sections: base } as TextPackage);
  const b = flattenVerses({ sections: theirs } as TextPackage);
  if (a.length !== b.length) throw new Error(`It has ${b.length} verses; the base wording has ${a.length}.`);
  const out: Record<string, Segment[]> = {};
  a.forEach((verse, i) => {
    if (verse.segments.length !== b[i].segments.length) {
      throw new Error(`Verse ${verse.number} has ${b[i].segments.length} segments; the base wording has ${verse.segments.length}.`);
    }
    if (JSON.stringify(verse.segments) !== JSON.stringify(b[i].segments)) out[String(verse.number)] = b[i].segments;
  });
  return out;
}

export function counts(sections: Section[]) {
  const verses = sections.reduce((n, s) => n + s.verses.length, 0);
  const headings = sections.filter(headingOf).length;
  const segments = headings + sections.reduce((n, s) => n + s.verses.reduce((m, v) => m + v.segments.length, 0), 0);
  return { sections: sections.length, verses, headings, segments }; // the headings are segments too
}

/**
 * Makes room for the section headings in an alignment made without them. The times
 * already there, and which ones were checked, move along; the headings start untimed.
 */
export function addHeadingTimes(reciter: DraftReciter, sections: Section[]): DraftReciter {
  const verses = flattenVerses({ sections } as TextPackage);
  const slots = reciter.timings && slotsWithoutHeadings(verses, reciter.timings.length);
  if (!slots) return reciter;
  const { files } = reciter;
  const moved = (i: number | string) => slots.indexOf(Number(i));
  return {
    ...reciter,
    timings: withHeadingTimes(verses, reciter.timings!),
    files: files && {
      ...files,
      unsure: files.unsure?.map(moved),
      pins: files.pins && Object.fromEntries(Object.entries(files.pins).map(([i, pin]) => [moved(i), pin])),
    },
  };
}

export interface Check {
  ok: boolean;
  blocking?: boolean; // can't publish until fixed
  text: string;
}

/** The "Before you publish" list. */
export function checks(draft: Draft): Check[] {
  const list: Check[] = [];
  const { segments } = counts(draft.sections);
  list.push({ ok: !!draft.title.trim() && !!draft.titleAr.trim(), blocking: true, text: 'Titles in English and Arabic' });
  list.push({ ok: segments > 0, blocking: true, text: 'Base wording is uploaded and valid' });
  list.push({ ok: draft.reciters.length > 0, blocking: true, text: 'At least one reciter' });

  const noAudio = draft.reciters.filter((r) => !r.audio);
  list.push({
    ok: noAudio.length === 0,
    text: noAudio.length ? `No audio yet: ${noAudio.map((r) => r.name).join(', ')}. Learners hear silence.` : 'Every reciter has audio',
  });
  const big = draft.reciters.filter((r) => (r.files?.audioBytes ?? 0) > MAX_AUDIO_BYTES);
  list.push({ ok: big.length === 0, blocking: true, text: big.length ? `Audio over 50 MB: ${big.map((r) => r.name).join(', ')}` : 'Audio is under 50 MB per reciter' });

  for (const r of draft.reciters.filter((r) => r.audio)) {
    const t = r.timings ?? [];
    if (t.length !== segments) {
      list.push({ ok: false, blocking: true, text: `${r.name}: the alignment has ${t.length} times for ${segments} segments.` });
      continue;
    }
    const unsure = r.files?.unsure?.length ?? 0;
    if (unsure) list.push({ ok: false, text: `${r.name}: ${unsure} automatic time${unsure > 1 ? 's' : ''} to check by ear.` });
    const missing = t.map((x, i) => (x ? 0 : i + 1)).filter(Boolean);
    if (missing.length) {
      list.push({
        ok: false,
        text: `${r.name}: segment${missing.length > 1 ? 's' : ''} ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''} ha${missing.length > 1 ? 've' : 's'} no time. Learners can play ${missing.length > 1 ? 'them' : 'it'}, but timing is guessed.`,
      });
    }
    // Much shorter than the others: usually a neighbour was given its time by mistake.
    const lengths = t.map((x) => (x ? x[1] - x[0] : Infinity));
    const typical = lengths.filter(Number.isFinite).sort((a, b) => a - b)[Math.floor((t.length - missing.length) / 2)] ?? 0;
    const short = lengths.map((l, i) => (l < typical / 4 ? i + 1 : 0)).filter(Boolean);
    if (short.length) {
      list.push({
        ok: false,
        text: `${r.name}: segment${short.length > 1 ? 's' : ''} ${short.slice(0, 5).join(', ')}${short.length > 5 ? '…' : ''} ${short.length > 1 ? 'are' : 'is'} far shorter than the others. Check the start and end.`,
      });
    }
  }
  return list;
}

/** What learners get: the draft without the CMS-only details. */
export function toPublished(draft: Draft): Omit<TextPackage, 'source' | 'version' | 'publishedAt'> {
  return {
    id: draft.id, title: draft.title, titleAr: draft.titleAr, short: draft.short, tone: draft.tone,
    sections: draft.sections,
    reciters: draft.reciters.map(({ files: _files, ...r }) => r),
  };
}

export function slugify(title: string) {
  return title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
}
