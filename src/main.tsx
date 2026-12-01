import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { AuthProvider } from "./contexts/AuthContext";
import { ErrorBoundary } from "./components/ErrorBoundary";

import { initClientObservability } from "./lib/observability";
import { MotionConfig } from "motion/react";

const staleAssetReloadKey = "bennie-vite-preload-reload-at";
window.addEventListener("vite:preloadError", (event: Event) => {
  // Only suppress Vite's error if a bounded reload is actually possible.
  // Storage can be blocked by privacy mode or embedded browser policy.
  try {
    const now = Date.now();
    const lastReload = Number(sessionStorage.getItem(staleAssetReloadKey) || 0);
    if (now - lastReload < 60_000) return;
    sessionStorage.setItem(staleAssetReloadKey, String(now));
    event.preventDefault();
    window.location.reload();
  } catch {
    // Allow the original lazy import error to reach the error boundary.
  }
});

const referralCode = new URLSearchParams(window.location.search).get("ref");
try { if (referralCode) localStorage.setItem("ref_platform", referralCode); } catch { /* Referral persistence must not prevent mounting. */ }

initClientObservability();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <MotionConfig reducedMotion="user">

          <App />
        </MotionConfig>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
