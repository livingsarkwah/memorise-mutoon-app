/**
 * The memorisation loop:
 *
 *   play segment → pause so the learner can repeat it → next segment
 *   … end of verse → play the verse again until it has been heard
 *   `repeatVerse` times → mark it learned → move to the next verse.
 *
 * A section heading comes before the section's first verse and is repeated the
 * same way, on its own: heard `repeatVerse` times, then the verse starts.
 *
 * With a range set, the end of its last verse leads back to its first one, until
 * the range has been played `times` times (or forever).
 *
 * This class knows nothing about React. Screens read `snapshot` through
 * `useRecitation()` (see useRecitation.ts) and call play/pause/next/previous.
 */
import type { Clock } from './clock';
import { FOREVER, type VerseRange } from '../state/store';
import { startTicker } from './ticker';

/** Silent samples pretend each segment lasts this long. */
export const SILENT_SEGMENT_SECONDS = 4;

/**
 * A segment the CMS couldn't time (null) plays from the end of the segment
 * before it to the start of the one after it.
 */
export function fillMissingTimings(timings: ([number, number] | null)[]): [number, number][] {
  return timings.map((t, i) => {
    if (t) return t;
    const before = timings.slice(0, i).reverse().find(Boolean);
    const after = timings.slice(i + 1).find(Boolean);
    const start = before ? before[1] : 0;
    return [start, after ? after[0] : start + SILENT_SEGMENT_SECONDS];
  });
}

/** The segmentIndex of a section heading: the one before the verse's first segment. */
export const HEADING = -1;

export interface Snapshot {
  verseIndex: number; // 0-based
  segmentIndex: number; // within the verse; HEADING for the section heading before it
  round: number; // 1..repeatVerse, of the verse or of the heading before it
  pass: number; // which time through the range, from 1
  playing: boolean;
}

export interface RecitationOptions {
  /** Number of segments in each verse, in order. */
  segmentsPerVerse: number[];
  /** For each verse, whether a section heading is read before it. */
  headings: boolean[];
  /** [start, end] per segment across the whole text; omit for silent samples. */
  timings?: [number, number][];
  clock: Clock;
  startVerseIndex: number;
  /** Read on every step, so settings changes apply straight away. */
  getSettings: () => { speed: number; pauseSeconds: number; repeatVerse: number };
  /** The verses to repeat as a group, or null. Also read on every step. */
  getRange: () => VerseRange | null;
  onVerseChange: (verseIndex: number) => void;
  onVerseLearned: (verseIndex: number) => void;
  /** Called with seconds of audio heard, every few seconds while playing. */
  onListened: (seconds: number) => void;
}

type Phase = 'stopped' | 'segment' | 'gap';

export class Recitation {
  snapshot: Snapshot;
  private phase: Phase = 'stopped';
  private gapStartedAt = 0;
  private stopTicker = () => {};
  private lastTick = 0;
  private unsavedSeconds = 0;
  private listeners = new Set<() => void>();
  private firstSegmentOfVerse: number[] = [];

  constructor(private o: RecitationOptions) {
    let n = 0;
    o.segmentsPerVerse.forEach((count, i) => {
      if (o.headings[i]) n++;
      this.firstSegmentOfVerse.push(n);
      n += count;
    });
    o.clock.onInterrupted = () => this.pause();
    this.snapshot = { verseIndex: o.startVerseIndex, segmentIndex: this.firstOf(o.startVerseIndex), round: 1, pass: 1, playing: false };
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  get verseCount() {
    return this.o.segmentsPerVerse.length;
  }

  play() {
    if (this.snapshot.playing) return;
    this.set({ playing: true });
    this.startSegment();
    this.lastTick = performance.now();
    this.stopTicker = startTicker(100, this.tick);
  }

  pause() {
    if (!this.snapshot.playing) return;
    this.stopTicker();
    this.o.clock.pause();
    this.phase = 'stopped';
    this.flushListening();
    this.set({ playing: false });
  }

  toggle() {
    this.snapshot.playing ? this.pause() : this.play();
  }

  next() {
    this.goTo(Math.min(this.snapshot.verseIndex + 1, (this.o.getRange()?.to ?? this.verseCount) - 1));
  }

  previous() {
    this.goTo(Math.max(this.snapshot.verseIndex - 1, (this.o.getRange()?.from ?? 1) - 1));
  }

  /** Call after the range was set or turned off. A new one plays from its first verse. */
  rangeChanged() {
    this.set({ pass: 1 });
    const range = this.o.getRange();
    if (!range) return;
    this.goTo(range.from - 1);
    this.play();
  }

  goTo(verseIndex: number) {
    this.set({ verseIndex, segmentIndex: this.firstOf(verseIndex), round: 1 });
    this.o.onVerseChange(verseIndex);
    if (this.snapshot.playing) this.startSegment();
  }

  destroy() {
    this.pause();
    this.o.clock.destroy();
    this.listeners.clear();
  }

  // ---- internals ----

  /** Where a verse starts: at the heading before it, if it has one. */
  private firstOf(verseIndex: number) {
    return this.o.headings[verseIndex] ? HEADING : 0;
  }

  private segmentTime(): [number, number] {
    const i = this.firstSegmentOfVerse[this.snapshot.verseIndex] + this.snapshot.segmentIndex;
    return this.o.timings?.[i] ?? [i * SILENT_SEGMENT_SECONDS, (i + 1) * SILENT_SEGMENT_SECONDS];
  }

  private startSegment() {
    const { clock } = this.o;
    clock.currentTime = this.segmentTime()[0];
    clock.playbackRate = this.o.getSettings().speed;
    clock.play().catch(() => this.pause()); // e.g. the audio file is missing
    this.phase = 'segment';
  }

  private tick = () => {
    const now = performance.now();
    // Read every time, so a change in the player takes effect straight away.
    const { speed, pauseSeconds } = this.o.getSettings();
    if (this.phase === 'segment') {
      if (this.o.clock.playbackRate !== speed) this.o.clock.playbackRate = speed;
      this.unsavedSeconds += (now - this.lastTick) / 1000;
      if (this.unsavedSeconds >= 5) this.flushListening();

      if (this.o.clock.currentTime >= this.segmentTime()[1]) {
        this.o.clock.pause();
        this.phase = 'gap';
        this.gapStartedAt = now;
      }
    } else if (this.phase === 'gap' && now - this.gapStartedAt >= pauseSeconds * 1000) {
      this.advance();
    }
    this.lastTick = now;
  };

  private advance() {
    const { verseIndex, segmentIndex, round, pass } = this.snapshot;
    const range = this.o.getRange();
    const { repeatVerse } = this.o.getSettings();

    if (segmentIndex === HEADING) {
      this.set(round < repeatVerse ? { round: round + 1 } : { segmentIndex: 0, round: 1 });
    } else if (segmentIndex + 1 < this.o.segmentsPerVerse[verseIndex]) {
      this.set({ segmentIndex: segmentIndex + 1 });
    } else if (round < repeatVerse) {
      this.set({ segmentIndex: 0, round: round + 1 });
    } else {
      this.o.onVerseLearned(verseIndex);
      if (range && verseIndex + 1 >= range.to) {
        const again = range.times === FOREVER || pass < range.times;
        if (!again) this.pause(); // done; "play" starts the range over
        this.set({ pass: again ? pass + 1 : 1 });
        this.goTo(range.from - 1);
        return;
      }
      if (verseIndex + 1 >= this.verseCount) {
        this.pause(); // finished the whole text
        return;
      }
      this.set({ verseIndex: verseIndex + 1, segmentIndex: this.firstOf(verseIndex + 1), round: 1 });
      this.o.onVerseChange(verseIndex + 1);
    }
    this.startSegment();
  }

  private flushListening() {
    if (this.unsavedSeconds > 0) this.o.onListened(this.unsavedSeconds);
    this.unsavedSeconds = 0;
  }

  private set(patch: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l());
  }
}
