/**
 * Hash-based routing: "#/stats", "#/play/tuhfatul-atfaal".
 * Hash URLs work the same on a web server, in an installed PWA and inside
 * the Android app, with no server configuration.
 */
import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'play'; textId: string };

export function parse(hash: string): Route {
  const [, page, id] = hash.replace(/^#/, '').split('/');
  if (page === 'stats') return { name: 'stats' };
  if (page === 'settings') return { name: 'settings' };
  if (page === 'play' && id) return { name: 'play', textId: decodeURIComponent(id) };
  return { name: 'home' };
}

export const href = {
  home: '#/',
  stats: '#/stats',
  settings: '#/settings',
  play: (textId: string) => `#/play/${encodeURIComponent(textId)}`,
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (l) => (window.addEventListener('hashchange', l), () => window.removeEventListener('hashchange', l)),
    () => location.hash,
  );
  return parse(hash);
}
