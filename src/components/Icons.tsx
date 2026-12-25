/** Stroke icons from the design. Decorative: screen readers skip them. */
type P = { size?: number };
const svg = (size: number) => ({
  width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true as const,
});
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const HomeIcon = ({ size = 24, filled = false }: P & { filled?: boolean }) => (
  <svg {...svg(size)} {...line} fill={filled ? 'var(--accent-soft)' : 'none'}><path d="M4 11l8-7 8 7v9H4z" /></svg>
);
export const StatsIcon = ({ size = 24 }: P) => (
  <svg {...svg(size)} {...line}><path d="M5 20V11M12 20V4M19 20v-6" /></svg>
);
export const PersonIcon = ({ size = 24 }: P) => (
  <svg {...svg(size)} {...line}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
);
export const FlameIcon = ({ size = 16 }: P) => (
  <svg {...svg(size)} {...line} stroke="var(--streak-icon)"><path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z" /></svg>
);
export const PlusIcon = ({ size = 16 }: P) => (
  <svg {...svg(size)} {...line} strokeWidth={2.4}><path d="M12 5v14M5 12h14" /></svg>
);
export const UploadIcon = ({ size = 22 }: P) => (
  <svg {...svg(size)} {...line}><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></svg>
);
export const PlayIcon = ({ size = 20 }: P) => (
  <svg {...svg(size)} fill="currentColor"><path d="M7 4l13 8-13 8z" /></svg>
);
export const PauseIcon = ({ size = 30 }: P) => (
  <svg {...svg(size)} fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>
);
export const PrevIcon = ({ size = 26 }: P) => (
  <svg {...svg(size)} fill="currentColor"><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg>
);
export const NextIcon = ({ size = 26 }: P) => (
  <svg {...svg(size)} fill="currentColor"><path d="M16 5h2v14h-2zM4 5l11 7L4 19z" /></svg>
);
export const BackIcon = ({ size = 24 }: P) => (
  <svg {...svg(size)} {...line} strokeWidth={2.2}><path d="M15 5l-7 7 7 7" /></svg>
);
export const ListIcon = ({ size = 24 }: P) => (
  <svg {...svg(size)} {...line} strokeWidth={2.2}><path d="M5 7h14M5 12h14M5 17h9" /></svg>
);
export const CheckIcon = ({ size = 22 }: P) => (
  <svg {...svg(size)} {...line} strokeWidth={2.6}><path d="M5 12l5 5 9-10" /></svg>
);
export const MailIcon = ({ size = 20 }: P) => (
  <svg {...svg(size)} {...line}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
);
