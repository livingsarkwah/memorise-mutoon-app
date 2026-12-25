/** Choose which verses to repeat, and how many times each verse and the whole range play. */
import { useState } from 'react';
import type { FlatVerse } from '../data/types';
import { FOREVER, RANGE_TIMES, REPEATS, type VerseRange } from '../state/store';
import { Sheet } from './Bits';

export function RangeSheet({ verses, current, range, repeatVerse, onStart, onTurnOff, onClose }: {
  verses: FlatVerse[];
  /** The verse on screen: a new range starts out as its section. */
  current: FlatVerse;
  range: VerseRange | null;
  /** The "Repeat verse" setting: how often each verse plays before the next. */
  repeatVerse: number;
  onStart: (range: VerseRange, repeatVerse: number) => void;
  onTurnOff: () => void;
  onClose: () => void;
}) {
  const [{ from, to, times }, setRange] = useState<VerseRange>(() => {
    if (range) return range;
    const section = verses.filter((v) => v.sectionIndex === current.sectionIndex);
    return { from: section[0].number, to: section[section.length - 1].number, times: 3 };
  });

  const [each, setEach] = useState(repeatVerse);

  return (
    <Sheet title="Repeat a range" onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); onStart({ from, to, times }, each); onClose(); }}>
        <div className="range-ends">
          <VerseSelect
            label="From" verses={verses} value={from}
            onChange={(v) => setRange({ from: v, to: Math.max(v, to), times })}
          />
          <VerseSelect
            label="To" verses={verses.slice(from - 1)} value={to}
            onChange={(v) => setRange({ from, to: v, times })}
          />
        </div>
        <TimesPicker label="Repeat each verse" columns={5} options={REPEATS} value={each} onChange={setEach} />
        <TimesPicker label="Repeat the whole range" columns={4} options={RANGE_TIMES} value={times} onChange={(n) => setRange({ from, to, times: n })} />
        <div className="muted" style={{ lineHeight: 1.5 }}>
          {each > 1 && from !== to && `Each verse plays ${each} times before the next one. `}
          {times === FOREVER ? 'The range repeats until you press pause.' : times > 1 && `Then the range starts again, ${times} times in all.`}
        </div>
        <button className="btn">Play {from === to ? `verse ${from}` : `verses ${from} to ${to}`}</button>
        {range && (
          <button type="button" className="link-btn" style={{ margin: '0 auto' }} onClick={() => { onTurnOff(); onClose(); }}>
            Turn off the range
          </button>
        )}
      </form>
    </Sheet>
  );
}

function TimesPicker({ label, columns, options, value, onChange }: {
  label: string;
  columns: number;
  options: number[];
  value: number;
  onChange: (times: number) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="choices" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
        {options.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={n === value} className="choice" onClick={() => onChange(n)}>
            {n === FOREVER ? 'Forever' : n === 1 ? 'Once' : `${n} times`}
          </button>
        ))}
      </div>
    </div>
  );
}

function VerseSelect({ label, verses, value, onChange }: {
  label: string;
  verses: FlatVerse[];
  value: number;
  onChange: (verse: number) => void;
}) {
  const sections = [...new Set(verses.map((v) => v.section))];
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {sections.map((s, i) => (
          <optgroup key={i} label={s.title}>
            {verses.filter((v) => v.section === s).map((v) => <option key={v.number} value={v.number}>Verse {v.number}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
