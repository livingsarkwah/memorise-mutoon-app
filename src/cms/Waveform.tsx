/**
 * The recording drawn as a sound wave that can be magnified, to place the playhead
 * exactly. It moves the <audio> element it is given and follows it while it plays.
 * The segments are shaded, so it shows where each one starts and ends.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Reciter } from '../data/types';
import { FRAME_SECONDS } from './align';
import { loudnessOf } from './recording';

const HEIGHT = 120;
const LABELS = 18; // room above the wave for the segment numbers
const FIRST_VIEW = 15; // seconds shown at first
const CLOSEST = 1; // seconds shown when fully magnified
const STEP = 0.05;
const FINE_STEP = 0.01;

/** The part of the recording on screen, in seconds. */
interface View { start: number; seconds: number }

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function Waveform({ audio, path, timings, selected }: {
  audio: RefObject<HTMLAudioElement | null>;
  path: string;
  timings: NonNullable<Reciter['timings']>;
  /** The segment last played or changed: its shading stands out. */
  selected: number | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loudness, setLoudness] = useState<number[] | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(0);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<View>({ start: 0, seconds: FIRST_VIEW });
  const total = (loudness?.length ?? 0) * FRAME_SECONDS;

  useEffect(() => {
    let cancelled = false;
    setLoudness(null);
    setError('');
    loudnessOf(path).then(
      (l) => !cancelled && setLoudness(l),
      (e) => !cancelled && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => { cancelled = true; };
  }, [path]);

  // Follow the playhead: when it leaves the view, turn to the part it is in.
  useEffect(() => {
    if (!total) return;
    let before = -1;
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const time = audio.current?.currentTime ?? 0;
      if (time === before) return;
      before = time;
      setNow(time);
      setView((v) => (time >= v.start && time <= v.start + v.seconds ? v : within(time - v.seconds * 0.15, v.seconds, total)));
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [audio, total]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [loudness]);

  // A smaller factor magnifies. The point `at` (the playhead if it is in view) stays where it is.
  const zoom = (factor: number, at?: number) =>
    setView((v) => {
      const seconds = clamp(v.seconds * factor, Math.min(CLOSEST, total), total);
      const inView = now >= v.start && now <= v.start + v.seconds;
      const fixed = at ?? (inView ? now : v.start + v.seconds / 2);
      return within(fixed - ((fixed - v.start) / v.seconds) * seconds, seconds, total);
    });

  // Pinching a trackpad (sent as ctrl + wheel) zooms; scrolling sideways moves along.
  // Added by hand because React's own wheel listener can't stop the page from zooming.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const sideways = e.deltaX || (e.shiftKey ? e.deltaY : 0);
      if (e.ctrlKey) zoom(Math.exp(clamp(e.deltaY, -50, 50) * 0.01), timeAt(e.clientX));
      else if (Math.abs(sideways) > Math.abs(e.shiftKey ? 0 : e.deltaY)) {
        setView((v) => within(v.start + (sideways / el.clientWidth) * v.seconds, v.seconds, total));
      } else return;
      e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  useEffect(() => {
    if (canvas.current && loudness && width) draw(canvas.current, width, loudness, view, timings, selected, now);
  }, [loudness, width, view, timings, selected, now]);

  const timeAt = (clientX: number) => {
    const box = canvas.current!.getBoundingClientRect();
    return view.start + clamp((clientX - box.left) / box.width, 0, 1) * view.seconds;
  };
  const moveTo = (time: number) => {
    if (audio.current) audio.current.currentTime = clamp(time, 0, total);
  };

  if (error) return <p className="muted">The sound wave can't be shown. {error}</p>;
  if (!loudness) return <p className="muted" role="status">Drawing the sound wave…</p>;

  const whole = view.seconds >= total;
  return (
    <div className="wave">
      <canvas
        ref={canvas} style={{ height: HEIGHT }} tabIndex={0} role="slider"
        aria-label="Place in the recording" aria-valuemin={0} aria-valuemax={total} aria-valuenow={now} aria-valuetext={clock(now)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); moveTo(timeAt(e.clientX)); }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && moveTo(timeAt(e.clientX))}
        onKeyDown={(e) => {
          const direction = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!direction) return;
          e.preventDefault();
          moveTo(now + direction * (e.shiftKey ? FINE_STEP : STEP));
        }}
      />
      {!whole && (
        <input
          type="range" aria-label="Part of the recording shown" min={0} max={total - view.seconds} step="any" value={view.start}
          onChange={(e) => setView(within(Number(e.target.value), view.seconds, total))}
        />
      )}
      <div className="wave-tools">
        <button className="btn small outline-grey" aria-label="Back 0.05 seconds" onClick={() => moveTo(now - STEP)}>− 0.05 s</button>
        <strong>{clock(now)}</strong>
        <button className="btn small outline-grey" aria-label="Forward 0.05 seconds" onClick={() => moveTo(now + STEP)}>+ 0.05 s</button>
        <span className="wave-zoom">
          <button className="btn small outline-grey" disabled={whole} onClick={() => zoom(2)}>Zoom out</button>
          <button className="btn small outline-grey" disabled={view.seconds <= CLOSEST} onClick={() => zoom(0.5)}>Zoom in</button>
          <button className="link-btn" disabled={whole} onClick={() => setView({ start: 0, seconds: total })}>Show all</button>
        </span>
      </div>
    </div>
  );
}

/** A view that stays inside the recording. */
function within(start: number, seconds: number, total: number): View {
  const shown = Math.min(seconds, total);
  return { start: clamp(start, 0, total - shown), seconds: shown };
}

function clock(time: number) {
  const hundredths = Math.round(time * 100);
  return `${Math.floor(hundredths / 6000)}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')}`;
}

function draw(
  el: HTMLCanvasElement, width: number, loudness: number[], view: View,
  timings: NonNullable<Reciter['timings']>, selected: number | null, now: number,
) {
  const ratio = window.devicePixelRatio || 1;
  el.width = Math.round(width * ratio);
  el.height = Math.round(HEIGHT * ratio);
  const g = el.getContext('2d')!;
  g.scale(ratio, ratio);
  const css = getComputedStyle(el);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const x = (time: number) => ((time - view.start) / view.seconds) * width;

  // The segments: a shaded band with a line at each end, and its number if there is room.
  g.font = `600 12px ${color('--font-body') || 'sans-serif'}`;
  g.textBaseline = 'middle';
  timings.forEach((t, i) => {
    if (!t || t[1] < view.start || t[0] > view.start + view.seconds) return;
    const [from, to] = [x(t[0]), x(t[1])];
    g.fillStyle = color(i === selected ? '--amber-soft' : '--accent-soft');
    g.fillRect(from, 0, to - from, HEIGHT);
    g.fillStyle = color(i === selected ? '--amber-text' : '--link');
    g.fillRect(from, 0, 1.5, HEIGHT);
    g.fillRect(to - 1.5, 0, 1.5, HEIGHT);
    const label = String(i + 1);
    // Kept in view when the segment starts before it.
    const at = Math.max(from, 0) + 6;
    if (at + g.measureText(label).width + 4 < to) g.fillText(label, at, LABELS / 2 + 2);
  });

  // The wave: one bar per pixel, from 40 dB under the loudest sound up to it.
  const loudest = loudness.reduce((a, b) => Math.max(a, b), -Infinity);
  const framesPerPixel = view.seconds / FRAME_SECONDS / width;
  const middle = LABELS + (HEIGHT - LABELS) / 2;
  g.fillStyle = color('--text');
  for (let px = 0; px < width; px++) {
    const from = Math.floor(view.start / FRAME_SECONDS + px * framesPerPixel);
    const to = Math.max(from + 1, Math.floor(view.start / FRAME_SECONDS + (px + 1) * framesPerPixel));
    let level = -Infinity;
    for (let f = from; f < to && f < loudness.length; f++) level = Math.max(level, loudness[f]);
    const half = Math.max(0.5, clamp((level - loudest + 40) / 40, 0, 1) * ((HEIGHT - LABELS) / 2 - 4));
    g.fillRect(px, middle - half, 1, half * 2);
  }

  g.fillStyle = color('--danger');
  g.fillRect(x(now) - 1, 0, 2, HEIGHT);
}
