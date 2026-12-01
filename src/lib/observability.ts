type SentryModule = typeof import("@sentry/react");
let pending: Promise<SentryModule | null> | null = null;
let listenersInstalled = false;

function loadObservability(): Promise<SentryModule | null> {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return Promise.resolve(null);
  if (!pending) {
    pending = import("@sentry/react").then(Sentry => {
      Sentry.init({
        dsn,
        environment: import.meta.env.VITE_VERCEL_ENV || import.meta.env.MODE,
        release: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA,
        integrations: [Sentry.browserTracingIntegration()],
        tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE || "0.05"),
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
      });
      return Sentry;
    }).catch(() => { pending = null; return null; });
  }
  return pending;
}

export function initClientObservability() {
  if (listenersInstalled || !import.meta.env.VITE_SENTRY_DSN) return;
  listenersInstalled = true;
  window.addEventListener("unhandledrejection", event => {
    captureClientError(event.reason, { source: "unhandledrejection" });
  });
  window.addEventListener("error", event => {
    captureClientError(event.error || event.message, { source: "window.error", filename: event.filename });
  });
  // Do not fetch or evaluate the monitoring SDK before first paint.
  // An early exception still triggers immediate lazy initialization.
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => { void loadObservability(); }, {timeout: 1500});
  } else {
    window.setTimeout(() => { void loadObservability(); }, 500);
  }
}

export function captureClientError(error: unknown, context: Record<string, unknown> = {}) {
  void loadObservability().then(Sentry => {
    if (!Sentry) return;
    Sentry.withScope(scope => {
      Object.entries(context).forEach(([key, value]) => {
        scope.setContext(key, typeof value === "object" && value !== null ? value as Record<string, unknown> : { value });
      });
      Sentry.captureException(error);
    });
  }).catch(() => {});
}
