/** Small building blocks shared by several screens. */
import { useEffect, type ReactNode } from 'react';

export function Progress({ value, thin, onDark }: { value: number; thin?: boolean; onDark?: boolean }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`track${thin ? ' thin' : ''}${onDark ? ' on-dark' : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <button type="button" role="switch" className="toggle" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

/** A bottom sheet with a dimmed backdrop. Escape or a tap outside closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <button className="sheet-backdrop" aria-label="Close" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="handle" />
        <h2>{title}</h2>
        {children}
      </div>
    </>
  );
}
