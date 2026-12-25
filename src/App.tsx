import { useEffect } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Nav } from './components/Nav';
import { useCatalog } from './data/catalog';
import { useRoute } from './router';
import { Home } from './screens/Home';
import { Player } from './screens/Player';
import { Settings } from './screens/Settings';
import { Statistics } from './screens/Statistics';
import { useAppState } from './state/store';

export function App() {
  const route = useRoute();
  const { texts, error } = useCatalog();
  useTheme(route.name === 'play');

  // Each screen starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.name]);

  if (error) return <p className="page">Couldn't load texts: {error}</p>;
  if (!texts) return null;

  if (route.name === 'play') {
    const text = texts.find((t) => t.id === route.textId);
    if (text) return <Player key={text.id} text={text} />;
  }

  return (
    <div className="app">
      <Nav route={route} />
      <main className="main">
        {route.name === 'stats' ? <Statistics texts={texts} />
          : route.name === 'settings' ? <Settings />
          : <Home texts={texts} />}
      </main>
    </div>
  );
}

/**
 * Applies Light/Dark/System by setting data-theme on <html>, and keeps the
 * phone's status bar readable (the player is always dark).
 */
function useTheme(onDarkScreen: boolean) {
  const { appearance } = useAppState().settings;
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = appearance === 'Dark' || (appearance === 'System' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = onDarkScreen ? '#12302E' : dark ? '#0B1816' : '#F2F5F1';
      document.head.append(meta);
      if (Capacitor.isNativePlatform()) {
        SystemBars.setStyle({ style: dark || onDarkScreen ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
      }
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [appearance, onDarkScreen]);
}
