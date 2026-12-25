/** Under the reciter list: keep the chosen reciter's audio on this device. */
import { useState } from 'react';
import { cancelDownload, download, formatMb, removeDownload, useDownloads } from '../data/downloads';

export function DownloadRow({ path }: { path: string }) {
  const { sizes, active } = useDownloads();
  const [failed, setFailed] = useState(false);

  const start = () => {
    setFailed(false);
    download(path).catch(() => setFailed(true));
  };

  return (
    <div className="download-row">
      <span className="muted" role="status">
        {path in active ? `Downloading… ${Math.round(active[path] * 100)}%`
          : path in sizes ? `Available offline · ${formatMb(sizes[path])}`
          : failed ? "Couldn't download. Check your connection and free space."
          : 'Plays over the internet'}
      </span>
      {path in active ? <button className="link-btn" onClick={() => cancelDownload(path)}>Cancel</button>
        : path in sizes ? <button className="link-btn" onClick={() => removeDownload(path)}>Remove</button>
        : <button className="link-btn" onClick={start}>{failed ? 'Try again' : 'Download'}</button>}
    </div>
  );
}
