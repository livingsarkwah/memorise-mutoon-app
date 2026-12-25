/** Clear the progress of one text, remove an imported text, or clear everything. */
import { clearAllProgress, clearTextProgress, removeImportedText } from '../actions';
import { useCatalog } from '../data/catalog';
import { verseCount } from '../data/flatten';
import { useAppState } from '../state/store';
import { Sheet } from './Bits';

export function ClearSheet({ onClose }: { onClose: () => void }) {
  const { progress } = useAppState();
  const texts = (useCatalog().texts ?? []).filter((t) => progress[t.id] || t.source === 'imported');

  return (
    <Sheet title="Clear progress" onClose={onClose}>
      <div className="muted" style={{ marginTop: 4, lineHeight: 1.5 }}>
        {texts.length ? 'Clearing one text keeps your streak, listening time and other texts.' : "You haven't started any texts yet."}
      </div>
      <div style={{ marginTop: 10 }}>
        {texts.map((t) => {
          const p = progress[t.id];
          return (
            <div key={t.id} className="clear-row">
              <div className="what">
                <div className="name">{t.title}</div>
                <div className="muted">{p ? `Verse ${p.verse} of ${verseCount(t)} · ${p.learned.length} learned` : 'Not started'}</div>
              </div>
              {p && <button className="link-btn" aria-label={`Clear ${t.title}`} onClick={() => clearTextProgress(t)}>Clear</button>}
              {t.source === 'imported' && (
                <button className="link-btn danger-link" aria-label={`Remove ${t.title}`} onClick={() => removeImportedText(t)}>Remove</button>
              )}
            </div>
          );
        })}
      </div>
      <button
        className="btn outline danger-link" style={{ marginTop: 18 }}
        onClick={async () => { if (await clearAllProgress()) onClose(); }}
      >
        Clear everything
      </button>
    </Sheet>
  );
}
