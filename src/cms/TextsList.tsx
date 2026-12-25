import { useEffect, useState } from 'react';
import { listRequests, listTexts, type TextRow } from './api';
import { counts } from './validate';

export function TextsList() {
  const [rows, setRows] = useState<TextRow[] | null>(null);
  const [newRequests, setNewRequests] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    listTexts().then(setRows, (e) => setError(e.message));
    listRequests().then((r) => setNewRequests(r.filter((x) => !x.handled).length), () => {});
  }, []);

  return (
    <>
      <div className="cms-head">
        <h1>Texts</h1>
        <a className="btn" href="#/new">New text</a>
      </div>
      {error && <p className="form-error">{error}</p>}
      {!rows && !error && <p className="muted">Loading…</p>}
      <div className="cms-list">
        {rows?.map((row) => {
          const c = counts(row.draft.sections);
          const changed = row.published && Date.parse(row.updated_at) > Date.parse(row.published.published_at) + 1000;
          return (
            <a key={row.id} className="cms-row" href={`#/text/${encodeURIComponent(row.id)}`}>
              <div style={{ flex: 1 }}>
                <div className="name">{row.draft.title || row.id}</div>
                <div className="muted">{c.verses} verses · {row.draft.reciters.length} reciter{row.draft.reciters.length === 1 ? '' : 's'}</div>
              </div>
              {row.published && <span className="pill ok">Published v{row.published.version}</span>}
              {(!row.published || changed) && <span className="pill draft">{row.published ? 'Unpublished changes' : 'Draft'}</span>}
            </a>
          );
        })}
        <a className="cms-row dashed" href="#/requests">
          <div style={{ flex: 1 }}>
            <div className="name">Requests from learners</div>
            <div className="muted">Texts people asked for from the app</div>
          </div>
          {newRequests > 0 && <span className="pill dark">{newRequests} new</span>}
        </a>
      </div>
    </>
  );
}
