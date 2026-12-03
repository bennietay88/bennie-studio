/** Invalidate pending profile loads on logout, user switches or newer loads. */
export function createAuthRequestGuard() {
  let userId: string | null = null;
  let generation = 0;
  return {
    setUser(next: string | null): boolean {
      if (next === userId) return false;
      userId = next;
      generation++;
      return true;
    },
    begin(uid: string): (() => boolean) | null {
      if (uid !== userId) return null;
      const request = ++generation;
      return () => userId === uid && generation === request;
    },
    invalidate() {
      userId = null;
      generation++;
    },
  };
}
