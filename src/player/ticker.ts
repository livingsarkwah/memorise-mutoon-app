/**
 * Like setInterval, but it keeps its pace when the page is in the background.
 *
 * Browsers slow down a hidden page's own timers to once a second or less, which
 * would make the segment loop overrun. Timers in a worker are not slowed down.
 */
export function startTicker(ms: number, tick: () => void): () => void {
  try {
    // Made from a string so there is no extra file to cache for offline use.
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = tick;
    return () => {
      worker.onmessage = null;
      worker.terminate();
    };
  } catch {
    const timer = window.setInterval(tick, ms);
    return () => window.clearInterval(timer);
  }
}
