/** Connects a Recitation to React and to the saved progress/stats. */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { audioUrl } from '../data/catalog';
import { flattenVerses, withHeadingTimes } from '../data/flatten';
import type { Reciter, TextPackage } from '../data/types';
import { getState, rangeFor, update, updateProgress } from '../state/store';
import { addListening } from '../state/stats';
import { syncReminders } from '../reminders';
import { hidePlayback, onPlaybackAction, showPlayback } from './background';
import { audioClock, SilentClock } from './clock';
import { fillMissingTimings, HEADING, Recitation, type Snapshot } from './Recitation';

const IDLE: Snapshot = { verseIndex: 0, segmentIndex: 0, round: 1, pass: 1, playing: false };

export function useRecitation(text: TextPackage, reciter: Reciter) {
  const [recitation, setRecitation] = useState<Recitation | null>(null);

  useEffect(() => {
    let created: Recitation | null = null;
    let cancelled = false;
    let stopActions = () => {};
    audioUrl(text, reciter).then((url) => {
      if (cancelled) return;
      const verses = flattenVerses(text);
      const start = startVerse(text, verses.length);
      created = new Recitation({
        segmentsPerVerse: verses.map((v) => v.segments.length),
        headings: verses.map((v) => !!v.heading),
        timings: url && reciter.timings ? fillMissingTimings(withHeadingTimes(verses, reciter.timings)) : undefined,
        clock: url ? audioClock(url) : new SilentClock(),
        startVerseIndex: start - 1,
        getSettings: () => getState().settings,
        getRange: () => rangeFor(getState(), text.id, verses.length),
        onVerseChange: (i) => updateProgress(text.id, { verse: i + 1 }),
        onVerseLearned: (i) => {
          const learned = getState().progress[text.id]?.learned ?? [];
          if (!learned.includes(i + 1)) updateProgress(text.id, { learned: [...learned, i + 1] });
        },
        onListened: (seconds) => update((s) => addListening(s, seconds)),
      });
      const r = created;
      // Lock-screen and headset controls, from the first time it plays.
      let shown = '';
      r.subscribe(() => {
        const { playing, verseIndex, pass } = r.snapshot;
        // `pass`: one verse repeated forever must still renew Android's wake lock.
        const now = `${playing} ${verseIndex} ${pass}`;
        if (now === shown || (!shown && !playing)) return;
        shown = now;
        showPlayback({ playing, title: `${text.title} · Verse ${verseIndex + 1}`, subtitle: reciter.name });
      });
      stopActions = onPlaybackAction((action) => {
        if (action === 'play') r.play();
        else if (action === 'pause') r.pause();
        else if (action === 'next') r.next();
        else r.previous();
      });
      setRecitation(created);
    });

    return () => {
      cancelled = true;
      stopActions();
      created?.destroy();
      hidePlayback();
      syncReminders(); // practiced today? then skip tonight's streak warning
    };
  }, [text, reciter]);

  // Until the audio is ready, show the verse the learner stopped at.
  const waiting = useMemo<Snapshot>(() => {
    const verses = flattenVerses(text);
    const verseIndex = startVerse(text, verses.length) - 1;
    return { ...IDLE, verseIndex, segmentIndex: verses[verseIndex].heading ? HEADING : 0 };
  }, [text]);
  const snapshot = useSyncExternalStore(
    recitation?.subscribe ?? noopSubscribe,
    () => recitation?.snapshot ?? waiting,
  );

  return { recitation, snapshot, isSilent: !reciter.audio };
}

/** Where the learner stopped, or the start of the range if that is outside it. */
function startVerse(text: TextPackage, count: number) {
  const saved = Math.min(getState().progress[text.id]?.verse ?? 1, count);
  const range = rangeFor(getState(), text.id, count);
  return range && (saved < range.from || saved > range.to) ? range.from : saved;
}

const noopSubscribe = () => () => {};
