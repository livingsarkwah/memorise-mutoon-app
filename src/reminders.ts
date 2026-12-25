/**
 * Daily reminder and streak warning, as local notifications.
 *
 * Only the Android app can schedule these (they need the notification
 * system of the phone). On the web and the iPhone PWA the settings rows
 * are hidden.
 */
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { practicedOn } from './state/stats';
import { getState } from './state/store';

export const remindersSupported = Capacitor.isNativePlatform();

const DAILY_ID = 1;
const WARNING_BASE_ID = 100; // ids 100..106: one per day of the coming week
const WARNING_HOUR = 21; // "Before 9 pm"

/** Asks for permission. Returns false if the user says no. */
export async function allowNotifications(): Promise<boolean> {
  if (!remindersSupported) return false;
  const { display } = await LocalNotifications.requestPermissions();
  return display === 'granted';
}

/** Re-plans every notification from the current settings. Safe to call often. */
export async function syncReminders() {
  if (!remindersSupported) return;
  const { settings } = getState();
  const ids = [DAILY_ID, ...Array.from({ length: 7 }, (_, i) => WARNING_BASE_ID + i)];
  await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });

  const notifications = [];

  if (settings.reminderOn) {
    const [hour, minute] = settings.reminderTime.split(':').map(Number);
    notifications.push({
      id: DAILY_ID,
      title: 'Time to practice',
      body: 'A few minutes of listening keeps the verses fresh.',
      schedule: { on: { hour, minute }, allowWhileIdle: true },
    });
  }

  if (settings.streakWarningOn) {
    // One warning per evening for the next week, skipping today if already practiced.
    // Each time the app opens or a session is saved this is planned again.
    for (let i = 0; i < 7; i++) {
      const at = new Date();
      at.setDate(at.getDate() + i);
      at.setHours(WARNING_HOUR - 1, 0, 0, 0);
      if (at <= new Date() || (i === 0 && practicedOn(getState(), at))) continue;
      notifications.push({
        id: WARNING_BASE_ID + i,
        title: 'Keep your streak',
        body: "You haven't practiced today yet.",
        schedule: { at, allowWhileIdle: true },
      });
    }
  }

  if (notifications.length) await LocalNotifications.schedule({ notifications });
}
