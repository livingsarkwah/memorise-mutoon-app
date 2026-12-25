/** "Request a text": saved to Supabase, where editors see it in the CMS. */
import { useState, type FormEvent } from 'react';
import { supabase } from '../data/supabase';
import { Sheet } from './Bits';

export function RequestSheet({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState('sending');
    const { error } = await supabase!.from('text_requests').insert({
      title: title.trim(), note: note.trim() || null, contact: contact.trim() || null,
    });
    setState(error ? 'error' : 'sent');
  };

  return (
    <Sheet title="Request a text" onClose={onClose}>
      {state === 'sent' ? (
        <div className="form">
          <p style={{ margin: 0, lineHeight: 1.5 }}>Thank you. The team will see your request.</p>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          <label className="field">
            <span>Which text?</span>
            <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Anything we should know (optional)</span>
            <textarea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="field">
            <span>Email, if you'd like a reply (optional)</span>
            <input type="email" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} />
          </label>
          {state === 'error' && <p className="form-error" role="alert">Couldn't send. Check your connection and try again.</p>}
          <button className="btn" disabled={state === 'sending'}>Send request</button>
        </form>
      )}
    </Sheet>
  );
}
