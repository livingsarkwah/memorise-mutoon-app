import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App } from './App';
import { loadLocal, refreshOnline } from './data/catalog';
import { syncReminders } from './reminders';
import { startSync } from './state/sync';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support for the website and the iPhone/Android PWA.
// The Android app already has every file inside it, so it skips this.
if ('serviceWorker' in navigator && !Capacitor.isNativePlatform() && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js');
}

// Show what's on the device straight away, then look for new texts online.
loadLocal().then(refreshOnline);

// Back up and share progress when the learner is signed in.
startSync();

// Plan the reminders again on every launch (streak warnings depend on today).
syncReminders();
