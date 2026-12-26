import { pickAndImportZip } from '../actions';
import { Progress } from '../components/Bits';
import { SunMark } from '../components/brand/SunMark';
import { TextMark, useMemorised } from '../components/brand/TextMark';
import { Wordmark } from '../components/brand/Wordmark';
import { FlameIcon, PlayIcon, PlusIcon, UploadIcon } from '../components/Icons';
import { isNew, refreshOnline, useCatalog } from '../data/catalog';
import { flattenVerses } from '../data/flatten';
import type { TextPackage } from '../data/types';
import { href } from '../router';
import { currentStreak, lastSevenDays, totalMinutes } from '../state/stats';
import { useAppState } from '../state/store';

function partOfDay(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

export function Home({ texts }: { texts: TextPackage[] }) {
  const state = useAppState();
  const streak = currentStreak(state);
  const week = lastSevenDays(state);
  const weekday = new Date().toLocaleDateString('en', { weekday: 'long' });

  const current = texts.find((t) => t.id === state.lastTextId) ?? texts[0];

  return (
    <div className="page">
      {/* Phones only: wide screens have the logo in the sidebar. */}
      <div className="home-brand"><SunMark size={28} base="var(--mark-base)" /><Wordmark size={24} /></div>
      <header className="home-head">
        <div>
          <div style={{ fontSize: 14, color: 'var(--muted)' }}>{weekday} {partOfDay()}</div>
          <h1 className="page-title">Good {partOfDay()}{state.name ? `, ${state.name}` : ''}</h1>
        </div>
        <a href={href.stats} className="streak-pill" aria-label={`${streak} day streak`}>
          <FlameIcon />{streak}
        </a>
      </header>

      <div className="home-top">
        {current && <ContinueCard text={current} />}
        <div className="card week-card">
          <div style={{ fontWeight: 600, fontSize: 16 }}>This week</div>
          <div className="muted" style={{ margin: '2px 0 16px' }}>
            {week.filter((d) => d.practiced).length} of 7 days practiced
          </div>
          <div className="week-dots">
            {week.map((d, i) => <span key={i} className={d.practiced ? 'on' : ''} title={d.label} />)}
          </div>
          <div className="muted" style={{ marginTop: 16 }}>{totalMinutes(week)} min listened</div>
        </div>
      </div>

      <div className="section-head">
        <h2>Your texts</h2>
        <button className="link-btn" onClick={pickAndImportZip}><PlusIcon />Add text</button>
      </div>

      <div className="text-list">
        {texts.map((t) => <TextCard key={t.id} text={t} />)}
        {texts.length === 0 && <NoTexts />}
        <button className="text-card import" onClick={pickAndImportZip}>
          <span className="tile"><UploadIcon /></span>
          <span className="body">
            <span className="name" style={{ display: 'block' }}>Import your own text</span>
            <span className="muted">Zip with audio and timings</span>
          </span>
        </button>
      </div>
    </div>
  );
}

/** The app ships without texts, so the first launch needs the internet. */
function NoTexts() {
  const { online } = useCatalog();
  return (
    <div className="card" role="status">
      {online === 'checking' ? 'Getting the texts…'
        : online === 'offline' ? (
          <>
            Couldn't get the texts. Check your internet connection.
            <button className="link-btn" onClick={refreshOnline}>Try again</button>
          </>
        ) : 'No texts yet. New ones will appear here.'}
    </div>
  );
}

function ContinueCard({ text }: { text: TextPackage }) {
  const { progress } = useAppState();
  const verses = flattenVerses(text);
  const n = Math.min(progress[text.id]?.verse ?? 1, verses.length);
  const verse = verses[n - 1];

  return (
    <a href={href.play(text.id)} className="continue">
      <div style={{ fontSize: 13, color: 'var(--player-muted)' }}>
        {progress[text.id] ? 'Continue where you left off' : 'Start learning'}
      </div>
      <div className="ar verse" lang="ar">{verse.segments[0].ar}</div>
      <div style={{ fontSize: 14, color: 'var(--player-soft)' }}>
        {text.title} · Section {verse.sectionIndex + 1} · Verse {n}
      </div>
      <div className="continue-row">
        <div style={{ flex: 1 }}>
          <Progress value={n / verses.length} onDark />
          <div style={{ fontSize: 12, color: 'var(--player-muted)', marginTop: 6 }}>{n} of {verses.length} verses</div>
        </div>
        <span className="play-dot" aria-hidden="true"><PlayIcon /></span>
      </div>
    </a>
  );
}

function TextCard({ text }: { text: TextPackage }) {
  const { learned, total, label } = useMemorised(text);
  return (
    <a href={href.play(text.id)} className="text-card">
      <span className={`tile ar${text.tone === 'amber' ? ' amber' : ''}`} lang="ar">{text.short}</span>
      <span className="body">
        <span className="name" style={{ display: 'block' }}>{text.title}</span>
        <span className="muted" style={{ display: 'block' }}>
          {total} verses · {text.reciters.length} reciter{text.reciters.length === 1 ? '' : 's'}
        </span>
        <span className="text-progress"><TextMark learned={learned} total={total} size={32} />{label}</span>
      </span>
      {isNew(text) && <span className="badge">New</span>}
    </a>
  );
}
