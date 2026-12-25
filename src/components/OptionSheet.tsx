/** A sheet listing every choice for one setting. Picking one closes it. */
import { CheckIcon } from './Icons';
import { Sheet } from './Bits';

export function OptionSheet<T extends string | number>({ title, hint, options, value, format, onSelect, onClose }: {
  title: string;
  hint?: string;
  options: T[];
  value: T;
  format: (v: T) => string;
  onSelect: (v: T) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {hint && <div className="muted" style={{ marginTop: 4 }}>{hint}</div>}
      <div role="radiogroup" aria-label={title} style={{ marginTop: 10 }}>
        {options.map((o) => (
          <button
            key={o} type="button" role="radio" aria-checked={o === value} className="option"
            onClick={() => { onSelect(o); onClose(); }}
          >
            {format(o)}
            {o === value && <CheckIcon />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
