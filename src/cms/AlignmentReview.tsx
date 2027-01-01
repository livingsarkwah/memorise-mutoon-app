/**
 * Listen to each segment and correct its times. Every time set or confirmed here is
 * kept ("pinned") when the recording is fitted again, so correcting one segment
 * also puts the ones around it right.
 */
import { useEffect, useRef, useState } from 'react';
import { flattenVerses, readingFor } from '../data/flatten';
import { storageUrl } from '../data/supabase';
import type { TextPackage } from '../data/types';
import { fileOf } from './recording';
import type { Draft, DraftReciter } from './validate';
import { Waveform } from './Waveform';

/** A player that should be playing but hasn't moved for this long is stuck. */
const STUCK_SECONDS = 3;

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
  const [src, setSrc] = useState<string>();
  const [restarted, setRestarted] = useState<number | null>(null); // where the player got stuck
  const lastRestart = useRef(-Infinity);

  // Play the downloaded file; if it can't be downloaded whole, stream it.
  const path = reciter.audio!;
  useEffect(() => {
    let url = '';
    let cancelled = false;
    setSrc(undefined);
    fileOf(path).then(
      (file) => { if (!cancelled) setSrc(url = URL.createObjectURL(file)); },
      () => { if (!cancelled) setSrc(storageUrl(path)); },
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  // When the browser's player fails (it loses the speakers, or can't read part of the
  // file) it ignores every control until it is loaded again.
  const restart = () => {
    const el = audio.current;
    // Failing again straight away: loading once more won't help.
    if (!el || performance.now() - lastRestart.current < STUCK_SECONDS * 1000) return;
    lastRestart.current = performance.now();
    const time = el.currentTime;
    el.load();
    el.currentTime = time;
    setPlaying(null);
    setRestarted(time);
  };
  useEffect(() => {
    let time = -1;
    let since = 0;
    const timer = window.setInterval(() => {
      const el = audio.current;
      if (!el || el.paused || el.ended || el.currentTime !== time) {
        time = el && !el.paused ? el.currentTime : -1;
        since = performance.now();
      } else if (performance.now() - since > STUCK_SECONDS * 1000) {
        restart();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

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
      if (audio.current && !audio.current.seeking && audio.current.currentTime >= end) {
        audio.current.pause();
        setPlaying(null);
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [end]);

  // Moving the playhead out of the segment means listening on from there.
  const onSeeking = () => {
    const segment = playing === null ? null : timings[playing];
    const time = audio.current!.currentTime;
    if (segment && (time < segment[0] - 0.01 || time >= segment[1])) setPlaying(null);
  };

  const play = (i: number) => {
    const el = audio.current!;
    if (playing === i || !timings[i]) {
      el.pause();
      return setPlaying(null);
    }
    el.currentTime = timings[i][0];
    setRestarted(null);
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
      // Keep start before end: a segment moved past its other side keeps its length.
      // Only the side set here is pinned, so the next fit finds the other one again.
      if (now[0] >= now[1]) {
        const length = list[i] ? list[i]![1] - list[i]![0] : 0;
        now[1 - side] = Math.max(0, Math.round((side ? time - length : time + length) * 100) / 100);
      }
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
        <audio ref={audio} controls preload="auto" src={src} onPause={() => setPlaying(null)} onSeeking={onSeeking} onError={restart} />
        {restarted !== null && (
          <p className="form-error" role="status">
            The sound stopped at {restarted.toFixed(2)} s, so the player was restarted. Press play to go on. If it always
            stops at the same spot, the audio file may be damaged there: save it again as a new MP3 and replace it.
          </p>
        )}
        <Waveform audio={audio} path={path} timings={timings} selected={selected} />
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
