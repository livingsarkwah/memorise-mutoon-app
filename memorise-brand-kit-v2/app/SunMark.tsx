// Memorise sun mark. Twelve rays, clockwise from the top.
// `lit` rays (0-12) are gold and sit a third longer than the rest, so progress
// shows even without colour. Use lit = Math.round(learned / total * 12).
// Never spin or pulse it as a loading spinner. Use `flat` for one-colour use.
type Props = {
  lit?: number; size?: number; base?: string; gold?: string; flat?: boolean; title?: string;
};

const W = 9, R0 = 27, REST = 42, RISEN = 47, RX = 1.6;

export function SunMark({ lit = 4, size = 48, base = 'currentColor', gold = '#F2B632', flat = false, title }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={title ? 'img' : undefined}
         aria-label={title} aria-hidden={title ? undefined : true}>
      {Array.from({ length: 12 }, (_, i) => {
        const on = i < lit;
        const outer = on && !flat ? RISEN : REST;
        return (
          <rect key={i} x={50 - W / 2} y={50 - outer} width={W} height={outer - R0} rx={RX}
                fill={on ? gold : base} transform={`rotate(${30 * i} 50 50)`} />
        );
      })}
    </svg>
  );
}
