import { verseCount } from '../../data/flatten';
import type { TextPackage } from '../../data/types';
import { useAppState } from '../../state/store';
import { SunMark } from './SunMark';

/** How much of a text is memorised. A new version of a text may be shorter than what was learned. */
export function useMemorised(text: TextPackage) {
  const { progress } = useAppState();
  const total = verseCount(text);
  const learned = (progress[text.id]?.learned ?? []).filter((n) => n <= total).length;
  return { learned, total, label: `${learned} of ${total} verses memorised` };
}

/** The sun as a progress mark. Always show the label beside it: the mark itself is decorative. */
export function TextMark({ learned, total, size }: { learned: number; total: number; size: number }) {
  // All twelve rays only for a finished text, so 60 of 61 must not round up.
  const complete = total > 0 && learned >= total;
  const lit = complete ? 12 : Math.min(11, Math.round((learned / total) * 12) || 0);
  return <SunMark lit={lit} size={size} base="var(--mark-base)" />;
}
