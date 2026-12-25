/**
 * Coalesce realtime invalidations into a bounded refresh.
 * Only one request runs at a time; events received during a request trigger
 * at most one follow-up. Hidden tabs retain a dirty bit instead of fetching.
 */
export function createCoalescedRefresh(
  run: () => Promise<void>,
  isVisible: () => boolean,
  schedule: (callback: () => void) => () => void = (callback) => {
    const timer = setTimeout(callback, 750);
    return () => clearTimeout(timer);
  },
) {
  let dirty = false;
  let disposed = false;
  let cancelTimer: (() => void) | null = null;
  let inFlight: Promise<void> | null = null;

  function arm() {
    if (disposed || !dirty || inFlight || cancelTimer || !isVisible()) return;
    cancelTimer = schedule(() => {
      cancelTimer = null;
      if (!disposed && dirty && isVisible()) {
        void refresh().catch(() => undefined);
      }
    });
  }

  function refresh(): Promise<void> {
    if (disposed) return Promise.resolve();
    if (cancelTimer) {
      cancelTimer();
      cancelTimer = null;
    }
    if (inFlight) {
      dirty = true;
      return inFlight;
    }
    dirty = false;
    inFlight = Promise.resolve()
      .then(run)
      .finally(() => {
        inFlight = null;
        arm();
      });
    return inFlight;
  }

  function notify() {
    if (disposed) return;
    dirty = true;
    arm();
  }

  function dispose() {
    disposed = true;
    dirty = false;
    cancelTimer?.();
    cancelTimer = null;
  }

  return { refresh, notify, visibilityChanged: arm, dispose };
}
