/**
 * Type your email → type the code we emailed you → with `askName`, tell us your
 * name, unless this device or your account already has one.
 */
import { useState, type FormEvent } from 'react';
import { getState, update } from '../state/store';
import { sendCode, syncNow, verifyCode } from '../state/sync';
import { Sheet } from './Bits';

export function SignInSheet({ onClose, askName }: { onClose: () => void; askName?: boolean }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'name'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (step === 'email') {
        await sendCode(email.trim());
        setStep('code');
      } else if (step === 'code') {
        await verifyCode(email.trim(), code.trim());
        if (!askName) return onClose();
        // Someone returning gets the name saved in their account.
        await syncNow();
        if (getState().name.trim()) return onClose();
        setStep('name');
      } else {
        update((s) => ({ ...s, name: name.trim() }));
        syncNow();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={step === 'name' ? "You're signed in" : 'Sign in to sync'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, margin: 0 }}>
          {step === 'email'
            ? "We'll email you a code. No password needed. Your progress on this device is kept and merged."
            : step === 'code'
              ? `Enter the code we sent to ${email}.`
              : 'What should we call you? You can change this any time in Settings.'}
        </p>
        {step === 'email' ? (
          <label className="field">
            <span>Email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        ) : step === 'code' ? (
          <label className="field">
            <span>Code</span>
            <input
              inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6,10}"
              value={code} onChange={(e) => setCode(e.target.value)}
            />
          </label>
        ) : (
          <label className="field">
            <span>Your name</span>
            <input
              autoFocus required maxLength={40} autoComplete="given-name" pattern=".*\S.*"
              value={name} onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{{ email: 'Send code', code: 'Sign in', name: 'Save' }[step]}</button>
        {step === 'code' && (
          <button type="button" className="link-btn" onClick={() => setStep('email')}>Use a different email</button>
        )}
        {step === 'name' && <button type="button" className="link-btn" onClick={onClose}>Not now</button>}
      </form>
    </Sheet>
  );
}
