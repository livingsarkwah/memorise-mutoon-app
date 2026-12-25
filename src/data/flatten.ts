import type { FlatVerse, Reciter, TextPackage } from './types';

/** Turns sections → verses into one numbered list. */
export function flattenVerses(text: TextPackage): FlatVerse[] {
  const out: FlatVerse[] = [];
  let segmentCount = 0;
  text.sections.forEach((section, sectionIndex) => {
    for (const verse of section.verses) {
      out.push({
        number: out.length + 1,
        section,
        sectionIndex,
        firstSegment: segmentCount,
        segments: verse.segments,
      });
      segmentCount += verse.segments.length;
    }
  });
  return out;
}

export function verseCount(text: TextPackage): number {
  return text.sections.reduce((n, s) => n + s.verses.length, 0);
}

/** The wording a reciter actually uses for a verse. */
export function wordingFor(verse: FlatVerse, reciter: Reciter | undefined) {
  return reciter?.wording?.[String(verse.number)] ?? verse.segments;
}
