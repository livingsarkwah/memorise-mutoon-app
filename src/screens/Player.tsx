import { useCallback, useState } from 'react';
import { Progress, Sheet } from '../components/Bits';
import { BackIcon, ListIcon, NextIcon, PauseIcon, PersonIcon, PlayIcon, PrevIcon } from '../components/Icons';
import { DownloadRow } from '../components/DownloadRow';
import { OptionSheet } from '../components/OptionSheet';
import { RangeSheet } from '../components/RangeSheet';
import { ReciterList } from '../components/ReciterList';
import { flattenVerses, readingFor } from '../data/flatten';
import type { TextPackage } from '../data/types';
import { HEADING } from '../player/Recitation';
import { useRecitation } from '../player/useRecitation';
import { href } from '../router';
import {
  FOREVER, formatSpeed, PAUSES, rangeFor, REPEATS, setRange, SPEEDS, updateProgress, updateSettings, useAppState,
} from '../state/store';

const ARABIC_SCALE = { Normal: 0.85, Large: 1, 'Extra large': 1.2 };

export function Player({ text }: { text: TextPackage }) {
  const state = useAppState();
  const { settings, progress } = state;
  const reciter = text.reciters.find((r) => r.id === progress[text.id]?.reciterId) ?? text.reciters[0];
  const { recitation, snapshot } = useRecitation(text, reciter);
  const [sheet, setSheet] = useState<'reciters' | 'sections' | 'speed' | 'repeat' | 'range' | 'pause' | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);

  const verses = flattenVerses(text);
  const range = rangeFor(state, text.id, verses.length);
  const rangeName = range && (range.from === range.to ? `Verse ${range.from}` : `Verses ${range.from}–${range.to}`);
  const verse = verses[snapshot.verseIndex];
  // Every segment of the text in order, section headings included, in the wording of the chosen reciter.
  const allSegments = verses.flatMap((v) => readingFor(v, reciter));
  const current = verse.firstSegment + snapshot.segmentIndex;
  const onHeading = snapshot.segmentIndex === HEADING;

  const chooseReciter = (id: string) => {
    recitation?.pause();
    updateProgress(text.id, { reciterId: id });
    setSheet(null);
  };

  const goToVerse = (number: number) => {
    // Going somewhere outside the range means being done with it.
    if (range && (number < range.from || number > range.to)) {
      setRange(text.id, null);
      recitation?.rangeChanged();
    }
    recitation?.goTo(number - 1);
    setSheet(null);
  };

  const reciterPicker = (
    <>
      <div className="muted" style={{ margin: '4px 0 14px' }}>
        {text.title} · your progress carries over between reciters
      </div>
      <ReciterList reciters={text.reciters} selectedId={reciter.id} onSelect={chooseReciter} />
      {text.source === 'online' && reciter.audio && <DownloadRow key={reciter.audio} path={reciter.audio} />}
      <div className="muted" style={{ marginTop: 14, lineHeight: 1.5 }}>
        When a reciter words a line differently, the text on screen switches to match their recording.
      </div>
    </>
  );

  return (
    <div className="player" style={{ ['--ar-scale' as string]: ARABIC_SCALE[settings.arabicSize] }}>
      <main className="player-main">
        <div className="player-top">
          <a href={href.home} className="icon-btn" aria-label="Back to Home"><BackIcon /></a>
          <div className="player-title">
            <div className="name">{text.title}</div>
            <div className="sub">Section {verse.sectionIndex + 1} · {verse.section.title}</div>
          </div>
          <button className="icon-btn" aria-label="Sections" onClick={() => setSheet('sections')}><ListIcon /></button>
        </div>

        {/* The current segment in a card, with the segment before and after it dimmed. */}
        <div className="verses" aria-live="polite">
          <div className="ar verse-dim" lang="ar">{allSegments[current - 1]?.ar ?? ''}</div>
          <div className="verse-now">
            <div className="ar seg" lang="ar">{allSegments[current].ar}</div>
            {settings.translation && allSegments[current].en && <div className="en">{allSegments[current].en}</div>}
          </div>
          <div className="ar verse-dim" lang="ar">{allSegments[current + 1]?.ar ?? ''}</div>
          <div className="verse-meta">
            {onHeading
              ? `Section heading · before verse ${verse.number} of ${verses.length}`
              : `Verse ${verse.number} of ${verses.length} · segment ${snapshot.segmentIndex + 1} of ${verse.segments.length}`}
            {settings.repeatVerse > 1 && ` · listen ${snapshot.round} of ${settings.repeatVerse}`}
            {range && (
              <div>
                {rangeName} · {range.times === FOREVER ? `time ${snapshot.pass}, repeating forever` : `time ${snapshot.pass} of ${range.times}`}
              </div>
            )}
          </div>
        </div>

        <div className="controls">
          <Progress value={verse.number / verses.length} onDark />
          <div className="ends"><span>Verse {verse.number}</span><span>{verses.length}</span></div>

          <div className="transport">
            <button className="icon-btn skip" aria-label="Previous verse" onClick={() => recitation?.previous()}><PrevIcon /></button>
            <button
              className="icon-btn main-btn" aria-label={snapshot.playing ? 'Pause' : 'Play'}
              disabled={!recitation} onClick={() => recitation?.toggle()}
            >
              {snapshot.playing ? <PauseIcon /> : <PlayIcon size={30} />}
            </button>
            <button className="icon-btn skip" aria-label="Next verse" onClick={() => recitation?.next()}><NextIcon /></button>
          </div>

          <div className="chips">
            <button className="chip reciter-chip" onClick={() => setSheet('reciters')}><PersonIcon size={16} />{reciter.name}</button>
            <button className="chip" aria-haspopup="dialog" onClick={() => setSheet('speed')}>
              Speed {formatSpeed(settings.speed)}
            </button>
            <button className="chip" aria-haspopup="dialog" onClick={() => setSheet('repeat')}>
              Repeat verse ×{settings.repeatVerse}
            </button>
            <button className={range ? 'chip on' : 'chip'} aria-haspopup="dialog" onClick={() => setSheet('range')}>
              {range ? `${rangeName} ${range.times === FOREVER ? 'forever' : `×${range.times}`}` : 'Repeat range'}
            </button>
            <button className="chip" aria-haspopup="dialog" onClick={() => setSheet('pause')}>
              Pause {settings.pauseSeconds} s
            </button>
          </div>
          {!reciter.audio && <div className="sample-note">Sample text without audio: the timing runs silently.</div>}
        </div>
      </main>

      <aside className="player-aside" aria-label="Reciter">
        <h2>Reciter</h2>
        {reciterPicker}
      </aside>

      {sheet === 'reciters' && <Sheet title="Choose a reciter" onClose={closeSheet}>{reciterPicker}</Sheet>}
      {sheet === 'speed' && (
        <OptionSheet
          title="Speed" options={SPEEDS} value={settings.speed} onClose={closeSheet}
          format={(v) => (v === 1 ? `${formatSpeed(v)} (normal)` : formatSpeed(v))} onSelect={(speed) => updateSettings({ speed })}
        />
      )}
      {sheet === 'repeat' && (
        <OptionSheet
          title="Repeat verse" hint="How many times each verse, and each section heading, is played" options={REPEATS} value={settings.repeatVerse} onClose={closeSheet}
          format={(v) => (v === 1 ? 'Once' : `${v} times`)} onSelect={(repeatVerse) => updateSettings({ repeatVerse })}
        />
      )}
      {sheet === 'range' && (
        <RangeSheet
          verses={verses} current={verse} range={range} repeatVerse={settings.repeatVerse} onClose={closeSheet}
          onStart={(r, repeatVerse) => { updateSettings({ repeatVerse }); setRange(text.id, r); recitation?.rangeChanged(); }}
          onTurnOff={() => { setRange(text.id, null); recitation?.rangeChanged(); }}
        />
      )}
      {sheet === 'pause' && (
        <OptionSheet
          title="Pause" hint="Time to repeat each segment yourself" options={PAUSES} value={settings.pauseSeconds} onClose={closeSheet}
          format={(v) => (v === 0 ? 'No pause' : `${v} second${v === 1 ? '' : 's'}`)} onSelect={(pauseSeconds) => updateSettings({ pauseSeconds })}
        />
      )}
      {sheet === 'sections' && (
        <Sheet title="Sections" onClose={closeSheet}>
          <div style={{ marginTop: 10 }}>
            {text.sections.map((section, i) => {
              const first = verses.find((v) => v.sectionIndex === i)!;
              return (
                <button key={i} className="section-link" onClick={() => goToVerse(first.number)}>
                  <span>{i + 1}. {section.title}</span>
                  <span className="muted">from verse {first.number}</span>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </div>
  );
}
