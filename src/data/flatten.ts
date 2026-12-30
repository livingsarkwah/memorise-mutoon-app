import type { FlatVerse, Reciter, Section, Segment, TextPackage } from './types';

/** Turns sections → verses into one numbered list. */
export function flattenVerses(text: TextPackage): FlatVerse[] {
  const out: FlatVerse[] = [];
  let segmentCount = 0;
  text.sections.forEach((section, sectionIndex) => {
    section.verses.forEach((verse, i) => {
      const heading = i === 0 ? headingOf(section) : undefined;
      if (heading) segmentCount++;
      out.push({
        number: out.length + 1,
        section,
        sectionIndex,
        heading,
        firstSegment: segmentCount,
        segments: verse.segments,
      });
      segmentCount += verse.segments.length;
    });
  });
  return out;
}

/** A section's heading as a segment to read, or undefined if it has none. */
export function headingOf(section: Section): Segment | undefined {
  return section.heading?.text ? { ar: section.heading.text, en: section.title } : undefined;
}

export function verseCount(text: TextPackage): number {
  return text.sections.reduce((n, s) => n + s.verses.length, 0);
}

/** The wording a reciter actually uses for a verse. */
export function wordingFor(verse: FlatVerse, reciter: Reciter | undefined) {
  return reciter?.wording?.[String(verse.number)] ?? verse.segments;
}

/** Everything read for a verse, in the order of the timings: its section heading, if any, then its segments. */
export function readingFor(verse: FlatVerse, reciter: Reciter | undefined): Segment[] {
  const segments = wordingFor(verse, reciter);
  return verse.heading ? [verse.heading, ...segments] : segments;
}

/**
 * Timings made before headings were read have no entries for them. For such a
 * list, returns where each segment's time is in it (null for a heading);
 * otherwise null: the list needs no change.
 */
export function slotsWithoutHeadings(verses: FlatVerse[], timingCount: number): (number | null)[] | null {
  let n = 0;
  const slots = verses.flatMap((v) => [...(v.heading ? [null] : []), ...v.segments.map(() => n++)]);
  return timingCount === n && slots.length > n ? slots : null;
}

/** Adds an untimed entry (null) for every heading if the timings have none. */
export function withHeadingTimes(verses: FlatVerse[], timings: NonNullable<Reciter['timings']>) {
  return slotsWithoutHeadings(verses, timings.length)?.map((i) => (i === null ? null : timings[i])) ?? timings;
}
