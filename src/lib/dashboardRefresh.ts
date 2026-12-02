/** Bound realtime refreshes to one running request and one trailing refresh. */
export function createDashboardRefresh(
  fetchData: (initial: boolean) => Promise<void>,
  delayMs = 400,
) {
  let disposed = false;
  let running = false;
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (disposed || running || timer !== undefined || !pending) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (!disposed && pending) run(false);
    }, delayMs);
  };
  const finish = () => { running = false; schedule(); };
  const run = (initial: boolean) => {
    if (disposed || running) return;
    pending = false;
    running = true;
    // Always release the slot, even if a fetch throws or rejects.
    Promise.resolve().then(() => disposed ? undefined : fetchData(initial)).then(finish, finish);
  };
  return {
    start() { if (!disposed && !running && timer === undefined) run(true); },
    request() { if (disposed) return; pending = true; schedule(); },
    dispose() {
      disposed = true;
      pending = false;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    },
  };
}
