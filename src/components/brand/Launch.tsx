import { SunMark } from './SunMark';
import { Wordmark } from './Wordmark';

/** Shown until the texts on this device are read. A still logo, not a loader. */
export function Launch() {
  return (
    <div className="launch">
      <SunMark size={112} />
      <Wordmark size={44} />
    </div>
  );
}
