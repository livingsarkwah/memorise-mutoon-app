/**
 * The player only needs a few things from audio: a position, a speed, and
 * play/pause. `Clock` is that subset, so a real <audio> element and the
 * silent stand-in (used by samples without audio) are interchangeable.
 */
export interface Clock {
  currentTime: number;
  playbackRate: number;
  play(): Promise<void>;
  pause(): void;
  /** Called when something else stops the sound: a phone call, another app. */
  onInterrupted?: () => void;
  destroy(): void;
}

export function audioClock(url: string): Clock {
  const audio = new Audio(url);
  audio.preload = 'auto';
  // Keep pitch natural when slowed down or sped up.
  audio.preservesPitch = true;
  let wanted = false; // should it be playing, as far as the player knows?
  const clock: Clock = {
    // A recording can end a moment before its last segment's end time.
    get currentTime() { return audio.ended ? Infinity : audio.currentTime; },
    set currentTime(t) { audio.currentTime = t; },
    get playbackRate() { return audio.playbackRate; },
    set playbackRate(r) { audio.playbackRate = r; },
    play: () => { wanted = true; return audio.play(); },
    pause: () => { wanted = false; audio.pause(); },
    destroy: () => {
      wanted = false;
      audio.pause();
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    },
  };
  audio.onpause = () => {
    if (wanted && audio.paused && !audio.ended) clock.onInterrupted?.();
  };
  return clock;
}

/** Counts time like audio would, without making a sound. */
export class SilentClock implements Clock {
  private base = 0;
  private startedAt: number | null = null;
  private rate = 1;

  get currentTime() {
    if (this.startedAt === null) return this.base;
    return this.base + ((performance.now() - this.startedAt) / 1000) * this.rate;
  }
  set currentTime(t: number) {
    this.base = t;
    if (this.startedAt !== null) this.startedAt = performance.now();
  }
  get playbackRate() { return this.rate; }
  set playbackRate(r: number) {
    this.currentTime = this.currentTime; // fold elapsed time in at the old rate
    this.rate = r;
  }
  play() {
    if (this.startedAt === null) this.startedAt = performance.now();
    return Promise.resolve();
  }
  pause() {
    this.base = this.currentTime;
    this.startedAt = null;
  }
  destroy() { this.pause(); }
}
