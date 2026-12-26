// "Memorise": Memo at weight 500, rise at 700. Sentence case only.
// Needs the Bricolage Grotesque font (500 and 700) to be loaded.
export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 500,
                   letterSpacing: '-0.012em', lineHeight: 1, fontSize: size, whiteSpace: 'nowrap' }}>
      Memo<b style={{ fontWeight: 700 }}>rise</b>
    </span>
  );
}
