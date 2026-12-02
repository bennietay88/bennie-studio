/** Coalesce only simultaneous requests within the exact authenticated scope. */
export function createScopedInFlight<A extends unknown[], T>(
  load: (scope: string, ...args: A) => Promise<T>,
) {
  const pending = new Map<string, Promise<T>>();
  return (scope: string, ...args: A): Promise<T> => {
    const current = pending.get(scope);
    if (current) return current;
    const next = Promise.resolve().then(() => load(scope, ...args));
    pending.set(scope, next);
    const clear = () => { if (pending.get(scope) === next) pending.delete(scope); };
    void next.then(clear, clear);
    return next;
  };
}
