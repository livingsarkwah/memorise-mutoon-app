/**
 * Playing on with the screen off, and the controls on the lock screen.
 *
 * Android app: a native foreground service (PlaybackService.java) keeps the app
 * running and shows the controls. Website and PWA: the browser's Media Session
 * shows the controls; how long it plays on in the background is up to the
 * browser (iPhones may stop it during a pause between segments).
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type PlaybackAction = 'play' | 'pause' | 'next' | 'previous';

interface PlaybackInfo {
  playing: boolean;
  title: string;
  subtitle: string;
}

interface PlaybackPlugin {
  show(info: PlaybackInfo): Promise<void>;
  hide(): Promise<void>;
  addListener(event: 'action', fn: (e: { action: PlaybackAction }) => void): Promise<PluginListenerHandle>;
}

const native = Capacitor.getPlatform() === 'android' ? registerPlugin<PlaybackPlugin>('Playback') : null;
const session = !native && 'mediaSession' in navigator ? navigator.mediaSession : null;

/** Shows the controls, or updates them. Call with `playing` as soon as it plays. */
export function showPlayback(info: PlaybackInfo) {
  native?.show(info).catch(() => {}); // it still plays while the app is open
  if (session) {
    session.metadata = new MediaMetadata({ title: info.title, artist: info.subtitle, artwork: [{ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    session.playbackState = info.playing ? 'playing' : 'paused';
  }
}

export function hidePlayback() {
  native?.hide().catch(() => {});
  if (session) {
    session.metadata = null;
    session.playbackState = 'none';
  }
}

/** Calls `fn` when a lock-screen, notification or headset button is pressed. */
export function onPlaybackAction(fn: (action: PlaybackAction) => void): () => void {
  if (native) {
    const handle = native.addListener('action', (e) => fn(e.action));
    return () => void handle.then((h) => h.remove());
  }
  if (!session) return () => {};
  const actions = { play: 'play', pause: 'pause', nexttrack: 'next', previoustrack: 'previous' } as const;
  const keys = Object.keys(actions) as (keyof typeof actions)[];
  for (const key of keys) session.setActionHandler(key, () => fn(actions[key]));
  return () => keys.forEach((key) => session.setActionHandler(key, null));
}
