/**
 * Listen to each segment and correct its times. Every time set or confirmed here is
 * kept ("pinned") when the recording is fitted again, so correcting one segment
 * also puts the ones around it right.
 */
import { useEffect, useRef, useState } from 'react';
import { flattenVerses, readingFor } from '../data/flatten';
import { storageUrl } from '../data/supabase';
import type { TextPackage } from '../data/types';
import type { Draft, DraftReciter } from './validate';
import { Waveform } from './Waveform';

export function AlignmentReview({ reciter, draft, busy, onChange, onFitAgain }: {
  reciter: DraftReciter;
  draft: Draft;
  busy: boolean;
  onChange: (patch: (r: DraftReciter) => Partial<DraftReciter>) => void;
  onFitAgain: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  const timings = reciter.timings ?? [];
  const unsure = reciter.files?.unsure ?? [];
  const pins = reciter.files?.pins ?? {};
  const rows = flattenVerses(draft as TextPackage).flatMap((verse) =>
    readingFor(verse, reciter).map((segment, k) => {
      const i = verse.firstSegment + k - (verse.heading ? 1 : 0);
      return { i, place: i < verse.firstSegment ? 'Section heading' : `Verse ${verse.number}`, ar: segment.ar };
    }),
  );
  const shown = showAll || !unsure.length ? rows : rows.filter((r) => unsure.includes(r.i));

  // Stop at the end of the segment being played.
  const end = playing === null ? null : timings[playing]?.[1] ?? null;
  useEffect(() => {
    if (end === null) return;
    const timer = window.setInterval(() => {
      if (audio.current && audio.current.currentTime >= end) {
        audio.current.pause();
        setPlaying(null);
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [end]);

  const play = (i: number) => {
    const el = audio.current!;
    if (playing === i || !timings[i]) {
      el.pause();
      return setPlaying(null);
    }
    el.currentTime = timings[i][0];
    setPlaying(i);
    setSelected(i);
    el.play().catch(() => setPlaying(null));
  };

  // Also pinned, so that fitting again can't move it.
  const markRight = (i: number) =>
    onChange((r) => ({
      files: { ...r.files, pins: { ...r.files?.pins, [i]: r.timings![i]! }, unsure: r.files?.unsure?.filter((x) => x !== i) },
    }));

  const setTime = (i: number, side: 0 | 1, value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    const time = Math.round(value * 100) / 100;
    setSelected(i);
    onChange((r) => {
      const list = [...(r.timings ?? [])];
      const now: [number, number] = [...(list[i] ?? [time, time])];
      now[side] = time;
      // Keep start before end; the other side is found again by the next fit.
      if (now[0] > now[1]) now[1 - side] = time;
      list[i] = now;
      const pin: [number | null, number | null] = [...(r.files?.pins?.[i] ?? [null, null])];
      pin[side] = time;
      if (pin[0] !== null && pin[1] !== null && pin[0] >= pin[1]) pin[1 - side] = null;
      return {
        timings: list,
        files: { ...r.files, pins: { ...r.files?.pins, [i]: pin }, unsure: r.files?.unsure?.filter((x) => x !== i) },
      };
    });
  };

  return (
    <div className="review">
      <div className="review-head">
        <audio ref={audio} controls preload="metadata" src={storageUrl(reciter.audio!)} onPause={() => setPlaying(null)} />
        <Waveform audio={audio} path={reciter.audio!} timings={timings} selected={selected} />
        <div className="review-tools">
          {unsure.length > 0 && (
            <button className="link-btn" onClick={() => setShowAll(!showAll)}>
              {showAll ? `Show only the ${unsure.length} to check` : `Show all ${rows.length}`}
            </button>
          )}
          <button className="btn small outline-grey" disabled={busy || !Object.keys(pins).length} onClick={onFitAgain}>
            Fit again around my changes
          </button>
        </div>
      </div>
      <p className="muted" style={{ lineHeight: 1.5, margin: '10px 0' }}>
        If a segment plays the wrong line, find the right place in the player above (zoom in
        and drag across the sound wave to be exact), press “Starts here”, then fit
        again: the lines around it follow. Spoken titles and repeated lines are where this happens most.
      </p>
      <div className="review-list">
        {shown.map(({ i, place, ar }) => (
          <div key={i} className={`review-row${unsure.includes(i) ? ' warn-border' : ''}`}>
            <button className="btn small outline-grey" disabled={!timings[i]} aria-label={`${playing === i ? 'Stop' : 'Play'} segment ${i + 1}`} onClick={() => play(i)}>
              {playing === i ? 'Stop' : 'Play'}
            </button>
            <div className="review-text">
              <div lang="ar" dir="rtl" className="ar-line">{ar}</div>
              <span className="muted">{place} · segment {i + 1}{pins[i] ? ' · confirmed' : ''}</span>
            </div>
            {([0, 1] as const).map((side) => (
              <div key={side} className="review-time">
                <TimeInput
                  label={`${side ? 'End' : 'Start'} of segment ${i + 1}, seconds`}
                  value={timings[i]?.[side]} onSet={(v) => setTime(i, side, v)}
                />
                <button className="link-btn" onClick={() => setTime(i, side, audio.current!.currentTime)}>
                  {side ? 'Ends here' : 'Starts here'}
                </button>
              </div>
            ))}
            {unsure.includes(i) && <button className="link-btn" disabled={!timings[i]} onClick={() => markRight(i)}>Looks right</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Applies the typed time when you leave the field or press Enter, not at every key. */
function TimeInput({ label, value, onSet }: { label: string; value?: number; onSet: (v: number) => void }) {
  const commit = (el: HTMLInputElement) => {
    if (el.value !== '' && Number(el.value) !== value) onSet(Number(el.value));
  };
  return (
    <input
      key={value} type="number" step="0.05" min="0" aria-label={label} defaultValue={value}
      onBlur={(e) => commit(e.currentTarget)}
      onKeyDown={(e) => e.key === 'Enter' && commit(e.currentTarget)}
    />
  );
}
