// Benchmarks are opt-in and restricted to the disposable local E2E fixture server.
export async function fixtureOrigin() {
  const url = new URL(process.env.P1_BENCHMARK_URL || "http://127.0.0.1:4173");
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Benchmark requires an HTTP loopback fixture at 127.0.0.1.");
  }
  const response = await fetch(new URL("/api/health-check", url), { redirect: "error", signal: AbortSignal.timeout(5000) });
  const health = await response.json();
  if (!response.ok || health?.dependencies?.supabase !== "test-fixture") throw new Error("Refusing to benchmark a non-fixture application.");
  return url.origin;
}
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  return Math.round(sorted[Math.max(0, Math.ceil(sorted.length*p)-1)] * 100) / 100;
}
