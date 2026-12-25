import { useState } from 'react';
import { emailLink, pickAndImportZip, saveSampleZip } from '../actions';
import { Toggle } from '../components/Bits';
import { ClearSheet } from '../components/ClearSheet';
import { RequestSheet } from '../components/RequestSheet';
import { SignInSheet } from '../components/SignInSheet';
import { refreshOnline, useCatalog, type OnlineStatus } from '../data/catalog';
import { formatMb, removeAllDownloads, useDownloads } from '../data/downloads';
import { supabase } from '../data/supabase';
import { deleteAccount, signOut, useAccount } from '../state/sync';
import { MailIcon } from '../components/Icons';
import { APP_VERSION } from '../config';
import { allowNotifications, remindersSupported, syncReminders } from '../reminders';
import { formatSpeed, PAUSES, REPEATS, SPEEDS, update, updateSettings, useAppState, type Settings as S } from '../state/store';

/** A settings row whose value is picked from a short list. */
function Choice<T extends string | number>({ label, value, options, format, onChange }: {
  label: string;
  value: T;
  options: T[];
  format?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <label className="row">
      <span>{label}</span>
      <select
        className="value-select"
        value={String(value)}
        onChange={(e) => onChange(options.find((o) => String(o) === e.target.value)!)}
      >
        {options.map((o) => <option key={String(o)} value={String(o)}>{format ? format(o) : String(o)}</option>)}
      </select>
    </label>
  );
}

const ONLINE_LABEL: Record<OnlineStatus, string> = {
  off: '', checking: 'Checking…', 'up-to-date': 'Up to date', updated: 'New texts added', offline: 'Offline · tap to retry',
};

export function Settings() {
  const { name, settings } = useAppState();
  const { online } = useCatalog();
  const downloaded = Object.values(useDownloads().sizes);
  const [sheet, setSheet] = useState<'sign-in' | 'request' | 'clear' | null>(null);
  const set = (patch: Partial<S>) => {
    updateSettings(patch);
    syncReminders();
  };
  const turnOn = async (key: 'reminderOn' | 'streakWarningOn', on: boolean) => {
    if (on && !(await allowNotifications())) {
      alert('Notifications are turned off for Memorise. You can allow them in your phone settings.');
      return;
    }
    set({ [key]: on });
  };

  return (
    <div className="page">
      <h1 className="page-title">Settings</h1>

      <div className="settings-grid">
        <div style={{ display: 'grid', gap: 'inherit' }}>
          <section className="card">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div className="avatar" aria-hidden="true">{(name || '?')[0].toUpperCase()}</div>
              <div style={{ flex: 1 }}>
                <label className="visually-hidden" htmlFor="name">Your name</label>
                <input
                  id="name" className="name-input" placeholder="Add your name" value={name} maxLength={40}
                  onChange={(e) => update((s) => ({ ...s, name: e.target.value }))}
                />
                <SavedWhere />
              </div>
            </div>
            <AccountPart onSignIn={() => setSheet('sign-in')} />
          </section>

          {remindersSupported && (
            <section className="card rows">
              <div className="row">
                <span>Daily reminder</span>
                <span className="value">
                  <input
                    type="time" className="time-input" aria-label="Reminder time" value={settings.reminderTime}
                    onChange={(e) => e.target.value && set({ reminderTime: e.target.value })}
                  />
                  <Toggle label="Daily reminder" on={settings.reminderOn} onChange={(on) => turnOn('reminderOn', on)} />
                </span>
              </div>
              <div className="row">
                <span>Streak warning</span>
                <span className="value">
                  Before 9 pm
                  <Toggle label="Streak warning" on={settings.streakWarningOn} onChange={(on) => turnOn('streakWarningOn', on)} />
                </span>
              </div>
            </section>
          )}

          <section className="card rows">
            <Choice label="Speed" value={settings.speed} options={SPEEDS} format={formatSpeed} onChange={(speed) => set({ speed })} />
            <Choice label="Pause between segments" value={settings.pauseSeconds} options={PAUSES} format={(v) => `${v} s`} onChange={(pauseSeconds) => set({ pauseSeconds })} />
            <Choice label="Repeat each verse" value={settings.repeatVerse} options={REPEATS} format={(v) => `×${v}`} onChange={(repeatVerse) => set({ repeatVerse })} />
            <Choice label="Arabic text size" value={settings.arabicSize} options={['Normal', 'Large', 'Extra large'] as S['arabicSize'][]} onChange={(arabicSize) => set({ arabicSize })} />
            <div className="row">
              <span>Translation</span>
              <Toggle label="Translation" on={settings.translation} onChange={(translation) => set({ translation })} />
            </div>
          </section>
        </div>

        <div style={{ display: 'grid', gap: 'inherit' }}>
          <section className="card rows">
            <Choice label="Appearance" value={settings.appearance} options={['System', 'Light', 'Dark'] as S['appearance'][]} onChange={(appearance) => set({ appearance })} />
            {supabase && (
              <button className="row" onClick={refreshOnline} disabled={online === 'checking'}>
                <span>Check for new texts</span><span className="value">{ONLINE_LABEL[online]}</span>
              </button>
            )}
            {supabase
              ? <button className="row" onClick={() => setSheet('request')}>Request a text</button>
              : <a className="row" href={emailLink('Text request')}>Request a text</a>}
            <button className="row" onClick={pickAndImportZip}>Import a zip</button>
            <button className="row" onClick={saveSampleZip}>Download a sample zip</button>
            {downloaded.length > 0 && (
              <button className="row" onClick={() => confirm('Remove all downloaded audio? You can still listen online.') && removeAllDownloads()}>
                <span>Remove downloaded audio</span>
                <span className="value">{formatMb(downloaded.reduce((a, b) => a + b, 0))}</span>
              </button>
            )}
          </section>

          <section className="card">
            <div style={{ fontWeight: 600, fontSize: 16 }}>Contact the team</div>
            <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--body)', margin: '6px 0 14px' }}>
              Found a bug, or want a text added? Send us a message.
            </p>
            <a className="btn outline" href={emailLink('Memorise feedback')}><MailIcon />Message the team</a>
          </section>

          <section className="card rows">
            <button className="row danger" onClick={() => setSheet('clear')}>Clear progress</button>
            <div className="row"><span>Version</span><span className="value">{APP_VERSION}</span></div>
          </section>
        </div>
      </div>

      {sheet === 'sign-in' && <SignInSheet askName onClose={() => setSheet(null)} />}
      {sheet === 'clear' && <ClearSheet onClose={() => setSheet(null)} />}
      {sheet === 'request' && <RequestSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

function SavedWhere() {
  const { email, status } = useAccount();
  if (!email) return <div className="muted">Saved on this device only</div>;
  const text = { syncing: 'Syncing…', synced: 'Synced', error: "Couldn't sync, will retry", 'signed-out': '' }[status];
  return <div className="muted">{email} · {text}</div>;
}

async function confirmDelete() {
  if (!confirm('Delete your account and the progress backed up online? Progress on this device stays.')) return;
  try {
    await deleteAccount();
  } catch {
    alert("Couldn't delete the account. Check your connection and try again.");
  }
}

/** The account half of the profile card, as in the design. */
function AccountPart({ onSignIn }: { onSignIn: () => void }) {
  const { email } = useAccount();
  const p = { fontSize: 14, lineHeight: 1.5, color: 'var(--body)', margin: '14px 0' };

  if (!supabase) {
    return <p style={{ ...p, marginBottom: 0 }}>You don't need an account. Your progress stays on this device.</p>;
  }
  if (email) {
    return (
      <>
        <p style={p}>Your progress is backed up and shared with your other devices.</p>
        <button className="btn outline" onClick={signOut}>Sign out</button>
        <button className="link-btn danger-link" style={{ margin: '8px auto 0' }} onClick={confirmDelete}>Delete account</button>
      </>
    );
  }
  return (
    <>
      <p style={p}>You don't need an account. Sign in to back up your progress and use it on another device.</p>
      <button className="btn" onClick={onSignIn}>Sign in to sync</button>
    </>
  );
}
