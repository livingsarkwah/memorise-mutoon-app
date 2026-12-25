import { useEffect, useState } from 'react';
import { listRequests, setHandled, type TextRequest } from './api';

export function Requests() {
  const [rows, setRows] = useState<TextRequest[] | null>(null);
  const [error, setError] = useState('');
  const load = () => listRequests().then(setRows, (e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const toggle = async (r: TextRequest) => {
    await setHandled(r.id, !r.handled).catch((e) => setError(e.message));
    load();
  };

  return (
    <>
      <div className="cms-head"><h1>Requests</h1></div>
      {error && <p className="form-error">{error}</p>}
      {rows?.length === 0 && <p className="muted">No requests yet.</p>}
      <div className="cms-list">
        {rows?.map((r) => (
          <div key={r.id} className={`cms-row${r.handled ? ' handled' : ''}`}>
            <div style={{ flex: 1 }}>
              <div className="name">{r.title}</div>
              {r.note && <div style={{ fontSize: 14, margin: '4px 0' }}>{r.note}</div>}
              <div className="muted">
                {new Date(r.created_at).toLocaleDateString()}
                {r.contact && <> · <a href={`mailto:${r.contact}`}>{r.contact}</a></>}
              </div>
            </div>
            <button className="btn small outline" onClick={() => toggle(r)}>{r.handled ? 'Mark as new' : 'Mark as handled'}</button>
          </div>
        ))}
      </div>
    </>
  );
}
