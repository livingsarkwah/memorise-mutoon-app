import type { Reciter } from '../data/types';
import { CheckIcon } from './Icons';

export function ReciterList({ reciters, selectedId, onSelect }: {
  reciters: Reciter[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="reciters" role="radiogroup" aria-label="Reciter">
      {reciters.map((r) => (
        <button key={r.id} type="button" role="radio" aria-checked={r.id === selectedId} className="reciter" onClick={() => onSelect(r.id)}>
          <span className="av" aria-hidden="true">{r.name[0]}</span>
          <span className="who">
            {r.name}
            <span className="muted" style={{ display: 'block', fontWeight: 400 }}>{r.description}</span>
          </span>
          {r.id === selectedId && <span className="check"><CheckIcon /></span>}
        </button>
      ))}
    </div>
  );
}
