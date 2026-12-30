/**
 * Edit one text: titles, base wording, reciters (audio + alignment + their
 * own wording), then save a draft or publish it to learners.
 */
import { useEffect, useState } from 'react';
import { Toggle } from '../components/Bits';
import { storageUrl } from '../data/supabase';
import type { TextPackage } from '../data/types';
import { flattenVerses, readingFor } from '../data/flatten';
import { align, measureLoudness } from './align';
import { AlignmentReview } from './AlignmentReview';
import { createDraft, deleteText, getText, publish, saveDraft, uploadAudio } from './api';
import {
  addHeadingTimes, checks, counts, MAX_AUDIO_BYTES, parseAlignment, parseSections, slugify, wordingDifferences,
  type Draft, type DraftReciter,
} from './validate';

const EMPTY: Draft = { id: '', title: '', titleAr: '', short: '', tone: 'teal', sections: [], reciters: [] };

async function readJson(file: File): Promise<unknown> {
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error(`${file.name} is not valid JSON.`);
  }
}

function audioSeconds(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const audio = new Audio(URL.createObjectURL(file));
    audio.onloadedmetadata = () => resolve(audio.duration);
    audio.onerror = () => resolve(undefined);
  });
}

// The last recording measured, so fitting it again is instant.
let measured: { path: string; loudness: number[] } | null = null;

async function loudnessOf(path: string) {
  if (measured?.path !== path) {
    const response = await fetch(storageUrl(path));
    if (!response.ok) throw new Error(`Couldn't load the audio (${response.status}).`);
    measured = { path, loudness: await measureLoudness(await response.blob()) };
  }
  return measured.loudness;
}

const mb = (bytes = 0) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const minutes = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

export function EditText({ id }: { id?: string }) {
  const [draft, setDraft] = useState<Draft | null>(id ? null : EMPTY);
  const [isNewText, setIsNewText] = useState(!id);
  const [version, setVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    getText(id).then((row) => {
      if (!row) return setMessage({ kind: 'error', text: `No text called "${id}".` });
      setDraft(row.draft);
      setVersion(row.published?.version ?? 0);
    }, (e) => setMessage({ kind: 'error', text: e.message }));
  }, [id]);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!draft) return message ? <p className="form-error">{message.text}</p> : <p className="muted">Loading…</p>;

  // Edits always apply to the latest draft, so two uploads finishing at
  // nearly the same time can't overwrite each other.
  const change = (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => {
    setDraft((d) => {
      const p = typeof patch === 'function' ? patch(d!) : patch;
      const next = { ...d!, ...p };
      if (isNewText && p.title !== undefined) next.id = slugify(p.title);
      return next;
    });
    setDirty(true);
    setMessage(null);
  };
  type ReciterPatch = Partial<DraftReciter> | ((r: DraftReciter) => Partial<DraftReciter>);
  const changeReciter = (id: string, patch: ReciterPatch) =>
    change((d) => ({
      reciters: d.reciters.map((r) => (r.id === id ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r)),
    }));
  const moveReciter = (i: number, by: number) =>
    change((d) => {
      const list = [...d.reciters];
      const [r] = list.splice(i, 1);
      list.splice(i + by, 0, r);
      return { reciters: list };
    });

  const run = async (what: () => Promise<string>) => {
    setBusy(true);
    try {
      setMessage({ kind: 'ok', text: await what() });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const store = async () => {
    if (!draft.id) throw new Error('Give the text an English title first.');
    if (isNewText) {
      await createDraft(draft);
      setIsNewText(false);
      history.replaceState(null, '', `#/text/${encodeURIComponent(draft.id)}`);
    } else {
      await saveDraft(draft);
    }
  };

  const save = () => run(async () => {
    await store();
    setDirty(false);
    return 'Draft saved. Learners still see the published version.';
  });

  const doPublish = () => run(async () => {
    await store();
    const v = await publish(draft, version);
    setVersion(v);
    setDirty(false);
    return `Published version ${v}. Apps pick it up the next time they check for new texts.`;
  });

  const remove = () => {
    if (!confirm(`Delete "${draft.title}" for everyone? Learners lose it at their next update.`)) return;
    run(async () => {
      await deleteText(draft.id);
      location.hash = '#/';
      return 'Deleted.';
    });
  };

  const list = checks(draft);
  const blocked = list.some((c) => c.blocking && !c.ok);
  const c = counts(draft.sections);

  return (
    <div className="edit">
      <div className="cms-head" style={{ flex: '1 1 100%' }}>
        <div>
          <a href="#/" className="muted">Texts</a><span className="muted"> / </span>
          <span className="muted">{draft.title || 'New text'}</span>
          <h1>{draft.title || 'New text'}</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn outline" disabled={busy} onClick={save}>Save draft</button>
          <button className="btn" disabled={busy || blocked} onClick={doPublish}>Publish version {version + 1}</button>
        </div>
      </div>
      {message && <p className={message.kind === 'ok' ? 'note ok-note' : 'form-error'} role="status" style={{ flex: '1 1 100%', margin: 0 }}>{message.text}</p>}

      <div className="edit-body">
        <section className="card">
          <h2>Text</h2>
          <div className="field-row">
            <label className="field"><span>Title in English</span>
              <input value={draft.title} onChange={(e) => change({ title: e.target.value })} /></label>
            <label className="field"><span>Title in Arabic</span>
              <input dir="rtl" lang="ar" className="ar-input" value={draft.titleAr} onChange={(e) => change({ titleAr: e.target.value })} /></label>
          </div>
          <div className="field-row">
            <label className="field"><span>Short Arabic label (home tile)</span>
              <input dir="rtl" lang="ar" className="ar-input" maxLength={8} value={draft.short} onChange={(e) => change({ short: e.target.value })} /></label>
            <label className="field"><span>Tile colour</span>
              <select value={draft.tone} onChange={(e) => change({ tone: e.target.value as Draft['tone'] })}>
                <option value="teal">Teal</option><option value="amber">Amber</option>
              </select></label>
          </div>
          {isNewText && <p className="muted">Address: {draft.id || '…'} (made from the English title, can't change later)</p>}

          <div className="field" style={{ marginTop: 16 }}>
            <span>Base wording (content.json)</span>
            <FileBox
              name={draft.contentFileName}
              detail={c.segments ? `${c.sections} sections · ${c.verses} verses · ${c.segments} segments${c.headings ? ` (${c.headings} headings)` : ''}` : 'Not uploaded yet'}
              status={c.segments ? <span className="ok">Valid</span> : null}
              accept=".json,application/json"
              onFile={(f) => run(async () => {
                const sections = parseSections(await readJson(f));
                change((d) => ({ sections, contentFileName: f.name, reciters: d.reciters.map((r) => addHeadingTimes(r, sections)) }));
                const { verses, headings } = counts(sections);
                return `${f.name}: ${verses} verses${headings ? ` and ${headings} headings` : ''} read.`;
              })}
            />
            <span className="muted" style={{ fontWeight: 400 }}>Every reciter uses this wording unless you give them their own.</span>
          </div>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="cms-head">
            <h2>Reciters</h2>
            <span className="muted">{draft.reciters.length} · learners see them in this order</span>
          </div>
          {draft.reciters.map((r, i) => (
            <ReciterCard
              key={r.id} reciter={r} draft={draft} busy={busy}
              onChange={(patch) => changeReciter(r.id, patch)}
              onMove={(by) => moveReciter(i, by)} first={i === 0} last={i === draft.reciters.length - 1}
              onRemove={() => change((d) => ({ reciters: d.reciters.filter((x) => x.id !== r.id) }))}
              run={run}
            />
          ))}
          <button
            className="add-btn"
            onClick={() => change((d) => ({
              reciters: [...d.reciters, { id: `reciter-${Date.now().toString(36)}`, name: 'New reciter', description: '', audio: null }],
            }))}
          >+ Add a reciter</button>
        </section>

        {!isNewText && <button className="link-btn danger-link" onClick={remove}>Delete this text</button>}
      </div>

      <aside className="edit-aside">
        <section className="card">
          <h2>Before you publish</h2>
          <div className="checks">
            {list.map((item, i) => (
              <div key={i}><span className={item.ok ? 'ok' : 'warn'}>{item.ok ? 'Done' : item.blocking ? 'Needed' : 'Check'}</span> {item.text}</div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>What learners get</h2>
          <p className="muted" style={{ lineHeight: 1.5 }}>
            Publishing replaces the version in everyone's app. Apps see it as an update and download only this text.
          </p>
          {version > 0 && (
            <a className="btn outline" href={`./index.html#/play/${encodeURIComponent(draft.id)}`} target="_blank" rel="noreferrer">
              Open published version in the app
            </a>
          )}
        </section>
      </aside>
    </div>
  );
}

function ReciterCard({ reciter: r, draft, busy, onChange, onMove, onRemove, first, last, run }: {
  reciter: DraftReciter;
  draft: Draft;
  busy: boolean;
  onChange: (patch: Partial<DraftReciter> | ((r: DraftReciter) => Partial<DraftReciter>)) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
  first: boolean;
  last: boolean;
  run: (what: () => Promise<string>) => void;
}) {
  const [ownWording, setOwnWording] = useState(!!r.wording);
  const [reviewing, setReviewing] = useState(false);
  const segments = counts(draft.sections).segments;

  const alignNow = () => run(async () => {
    const list = flattenVerses(draft as TextPackage).flatMap((v, n, all) =>
      readingFor(v, r).map((s, k) => ({
        text: s.ar,
        heading: !!v.heading && k === 0,
        sectionStart: k === (v.heading ? 1 : 0) && all[n - 1]?.sectionIndex !== v.sectionIndex,
      })));
    const { timings, unsure } = align(await loudnessOf(r.audio!), list, r.files?.pins);
    onChange((cur) => ({ timings, files: { ...cur.files, alignmentName: 'Made automatically', unsure } }));
    setReviewing(true);
    return `${r.name}: ${timings.filter(Boolean).length} of ${timings.length} segments timed. Listen to the ${unsure.length} marked ones, then save the draft.`;
  });
  const timed = (r.timings ?? []).filter(Boolean).length;
  const differs = Object.keys(r.wording ?? {});
  // Missing audio, plus any check about this reciter's alignment.
  const problems = (r.audio ? 0 : 1) + checks(draft).filter((c) => !c.ok && c.text.startsWith(`${r.name}:`)).length;

  return (
    <div className="card">
      <div className="reciter-head">
        <span className="av" aria-hidden="true">{(r.name || '?')[0].toUpperCase()}</span>
        <div style={{ flex: 1, display: 'grid', gap: 6 }}>
          <input className="plain-input name" aria-label="Reciter name" value={r.name} onChange={(e) => onChange({ name: e.target.value })} />
          <input className="plain-input" aria-label="Description" placeholder="Description, e.g. Slow, clear"
            value={r.description} onChange={(e) => onChange({ description: e.target.value })} />
        </div>
        {problems === 0 ? <span className="ok">Ready</span> : <span className="warn">{problems} to check</span>}
      </div>

      <div className="field-row" style={{ marginTop: 16 }}>
        <div className="field"><span>Audio</span>
          <FileBox
            name={r.files?.audioName}
            detail={r.audio ? [minutes(r.files?.audioSeconds), mb(r.files?.audioBytes)].filter(Boolean).join(' · ') : 'No audio yet'}
            accept="audio/*"
            disabled={busy || !draft.id}
            onFile={(f) => run(async () => {
              if (f.size > MAX_AUDIO_BYTES) throw new Error(`${f.name} is ${mb(f.size)}; the limit is 50 MB.`);
              const [path, seconds] = await Promise.all([uploadAudio(draft.id, r.id, f), audioSeconds(f)]);
              onChange((cur) => ({ audio: path, files: { ...cur.files, audioName: f.name, audioBytes: f.size, audioSeconds: seconds, pins: undefined, unsure: undefined } }));
              return `${f.name} uploaded. Save the draft to keep it.`;
            })}
          />
        </div>
        <div className="field"><span>Alignment JSON</span>
          <FileBox
            name={r.files?.alignmentName}
            detail={r.timings ? `${timed} of ${segments} segments timed` : 'Start and end time of every segment'}
            warn={!!r.timings && timed !== segments}
            accept=".json,application/json"
            onFile={(f) => run(async () => {
              const timings = parseAlignment(await readJson(f));
              onChange((cur) => addHeadingTimes(
                { ...cur, timings, files: { ...cur.files, alignmentName: f.name, pins: undefined, unsure: undefined } }, draft.sections,
              ));
              return `${f.name}: ${timings.filter(Boolean).length} times read.`;
            })}
          />
        </div>
      </div>
      {r.audio && segments > 0 && (
        <div className="align-actions">
          <button className="link-btn" disabled={busy}
            onClick={() => (!r.timings || confirm(`Replace the current times of ${r.name}? Times you set by hand are kept.`)) && alignNow()}>
            {busy ? 'Working…' : r.timings ? 'Regenerate the alignment' : 'Align automatically'}
          </button>
          {r.timings && (
            <button className="link-btn" onClick={() => setReviewing(!reviewing)}>{reviewing ? 'Hide the times' : 'Check the times'}</button>
          )}
        </div>
      )}
      {reviewing && r.audio && r.timings && (
        <AlignmentReview reciter={r} draft={draft} busy={busy} onChange={onChange} onFitAgain={alignNow} />
      )}

      <div className="toggle-row">
        <span>This reciter words the text differently</span>
        <Toggle label="This reciter words the text differently" on={ownWording} onChange={(on) => {
          setOwnWording(on);
          if (!on) onChange((cur) => ({ wording: undefined, files: { ...cur.files, wordingName: undefined } }));
        }} />
      </div>
      {ownWording && (
        <FileBox
          name={r.files?.wordingName}
          detail={r.wording
            ? `${differs.length} difference${differs.length === 1 ? '' : 's'} from base${differs.length ? ' · verse ' + differs.slice(0, 6).join(', verse ') : ''}`
            : 'Upload their content.json; only the verses that differ are kept'}
          accept=".json,application/json"
          onFile={(f) => run(async () => {
            const wording = wordingDifferences(draft.sections, parseSections(await readJson(f)));
            onChange((cur) => ({ wording, files: { ...cur.files, wordingName: f.name } }));
            return `${f.name}: ${Object.keys(wording).length} verses differ.`;
          })}
        />
      )}

      <div className="reciter-actions">
        <button className="link-btn" disabled={first} onClick={() => onMove(-1)}>Move up</button>
        <button className="link-btn" disabled={last} onClick={() => onMove(1)}>Move down</button>
        <button className="link-btn danger-link" onClick={() => confirm(`Remove ${r.name}?`) && onRemove()}>Remove</button>
      </div>
    </div>
  );
}

/** A file slot: shows what's uploaded, with a button to choose a new file. */
function FileBox({ name, detail, status, warn, accept, disabled, onFile }: {
  name?: string;
  detail: string;
  status?: React.ReactNode;
  warn?: boolean;
  accept: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}) {
  return (
    <div className={`file${warn ? ' warn-border' : ''}`}>
      <div style={{ flex: 1, minWidth: 0 }}>
        {name && <div className="file-name">{name}</div>}
        <div className="muted" style={{ fontWeight: 400 }}>{detail}</div>
      </div>
      {status}
      <label className={`btn small outline-grey${disabled ? ' disabled' : ''}`}>
        {name ? 'Replace' : 'Upload'}
        <input type="file" accept={accept} disabled={disabled} className="visually-hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
      </label>
    </div>
  );
}
