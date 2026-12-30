/**
 * The shape of a text package (a "content.json" file).
 *
 * A text is split into sections, each section into verses, and each verse
 * into short segments: the pieces a learner hears and repeats one at a time.
 *
 * Verses are numbered 1..N across the WHOLE text (not per section). Audio
 * timings follow the same order: one entry per segment, through every verse.
 *
 * A section can have a heading that is recited too. It is one segment of its
 * own, just before the section's first verse: it has its own entry in the
 * timings, but it is not a verse and doesn't change the verse numbers.
 */
export interface Segment {
  ar: string; // Arabic wording, with harakat
  en?: string; // optional translation
}

export interface Verse {
  segments: Segment[];
}

export interface Heading {
  id?: string; // e.g. "h2"
  text: string; // Arabic wording, with harakat
}

export interface Section {
  title: string;
  titleAr?: string;
  /** Read aloud before the first verse. The section's title is its translation. */
  heading?: Heading;
  verses: Verse[];
}

export interface Reciter {
  id: string;
  name: string;
  description: string; // e.g. "Slow, clear"
  /**
   * The recording, or null for a silent sample. A file name in the text's
   * folder for bundled and imported texts; a storage path for online texts.
   */
  audio: string | null;
  /** [start, end] in seconds for every segment, in order. null = not timed. */
  timings?: ([number, number] | null)[];
  /**
   * When this reciter words a verse differently, the verse number maps to
   * the segments they actually recite. The screen switches to match.
   */
  wording?: Record<string, Segment[]>;
}

export interface TextPackage {
  id: string;
  title: string;
  titleAr: string;
  /** Short Arabic label for the tile on the home screen. */
  short: string;
  /** Tile colour: "teal" or "amber". */
  tone?: 'teal' | 'amber';
  isNew?: boolean;
  sections: Section[];
  reciters: Reciter[];

  // Filled in by the app when loading, not part of content.json:
  source?: 'bundled' | 'imported' | 'online';
  version?: number;
  publishedAt?: string;
}

/** A verse flattened out of its section, used by the player and stats. */
export interface FlatVerse {
  number: number; // 1-based, across the whole text
  section: Section;
  sectionIndex: number;
  /** The section heading read just before this verse, if any. */
  heading?: Segment;
  /** Index of this verse's first segment in the timings list. A heading is the one before it. */
  firstSegment: number;
  segments: Segment[];
}
