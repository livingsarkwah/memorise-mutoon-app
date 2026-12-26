import { TextMark, useMemorised } from '../components/brand/TextMark';
import type { TextPackage } from '../data/types';
import {
  allTimeSeconds, currentStreak, formatDuration, lastSevenDays, longestStreak, practicedOn, totalMinutes,
} from '../state/stats';
import { useAppState } from '../state/store';

export function Statistics({ texts }: { texts: TextPackage[] }) {
  const state = useAppState();
  const streak = currentStreak(state);
  const week = lastSevenDays(state);
  const thisWeek = totalMinutes(week);
  const diff = thisWeek - totalMinutes(lastSevenDays(state, 1));
  const tallest = Math.max(1, ...week.map((d) => d.minutes));
  const learned = Object.values(state.progress).reduce((n, p) => n + p.learned.length, 0);

  return (
    <div className="page">
      <h1 className="page-title">Statistics</h1>

      <div className="stats-grid">
        <section className="streak-card" aria-label="Streak">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <div className="big">{streak}</div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>day streak</div>
          </div>
          <div style={{ fontSize: 14, color: 'var(--player-soft)', marginTop: 6 }}>
            {practicedOn(state, new Date()) ? "You've practiced today." : 'Listen for a minute today to keep it going.'}{' '}
            Your longest streak is {longestStreak(state)} days.
          </div>
          <div className="streak-days">
            {week.map((d, i) => (
              <div key={i} className={d.isToday ? 'today' : ''}>
                <span className={d.practiced ? 'on' : ''} />{d.label}
              </div>
            ))}
          </div>
        </section>

        <section className="card" aria-label="Minutes this week">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <div>
              <span style={{ font: '700 32px var(--font-display)' }}>{thisWeek}</span>{' '}
              <span style={{ fontSize: 15, color: 'var(--muted)' }}>min this week</span>
            </div>
            <div style={{ fontSize: 13, color: diff >= 0 ? 'var(--positive)' : 'var(--muted)', fontWeight: 600, flex: 'none' }}>
              {diff >= 0 ? '+' : '−'}{Math.abs(diff)} vs last week
            </div>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>Counts only time spent listening</div>
          <div className="bars">
            {week.map((d, i) => (
              <div
                key={i}
                className={d.minutes === 0 ? 'empty' : d.isToday ? 'today' : ''}
                style={{ height: `${Math.max(8, (d.minutes / tallest) * 96)}px` }}
                title={`${d.label}: ${d.minutes} min`}
              />
            ))}
          </div>
          <div className="bar-labels">{week.map((d, i) => <span key={i}>{d.label}</span>)}</div>
        </section>

        <div className="stat-pair">
          <div className="card"><div className="num">{formatDuration(allTimeSeconds(state))}</div><div className="muted">all time</div></div>
          <div className="card"><div className="num">{learned}</div><div className="muted">verses learned</div></div>
        </div>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 16 }}>By text</div>
          {texts.map((t) => <ByText key={t.id} text={t} />)}
        </section>
      </div>
    </div>
  );
}

function ByText({ text }: { text: TextPackage }) {
  const { learned, total, label } = useMemorised(text);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <TextMark learned={learned} total={total} size={64} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 15 }}>{text.title}</div>
        <div className="muted" style={{ marginTop: 2 }}>{label}</div>
      </div>
    </div>
  );
}
