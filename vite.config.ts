import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` makes every asset path relative, so the same build works
// on a web server, as an installed PWA and inside the Android app.
// Two pages: the learner app (index.html) and the editors' CMS (cms.html).
// `--mode android` builds only the learner app, into dist-android/: the CMS has
// no place inside the phone app.
const pages = (mode: string): Record<string, string> =>
  mode === 'android' ? { app: 'index.html' } : { app: 'index.html', cms: 'cms.html' };

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  build: {
    outDir: mode === 'android' ? 'dist-android' : 'dist',
    rollupOptions: {
      input: pages(mode),
    },
  },
}));
