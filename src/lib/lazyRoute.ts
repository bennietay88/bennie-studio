import { lazy as reactLazy, type ComponentType } from "react";
import { shouldRetryLazyChunkLoad } from "./lazyChunkRecovery";
const CHUNK_RETRY_KEY = "bt_chunk_retry_once";
let documentNavigationStarted = false;

if (typeof window !== "undefined") {
  // Remove legacy persistent preview/contact details from older releases.
  // Session-scoped preview state remains intact for the current tab.
  try {
    window.localStorage.removeItem("bt_preview_intent");
    window.localStorage.removeItem("bt_contact_brief");
  } catch { /* Storage can be blocked in privacy-restricted browsers. */ }
  window.addEventListener("beforeunload", () => { documentNavigationStarted = true; }, { once: true });
  window.addEventListener("pagehide", () => { documentNavigationStarted = true; }, { once: true });
}

// Vite assets are content-hashed. A browser that cached the previous index
// can request an old lazy chunk after a deployment, so recover once with a
// cache-busting URL before showing the global error boundary.
export const lazy = <T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
) => reactLazy(async () => {
  try {
    const module = await importer();
    try {
      sessionStorage.removeItem(CHUNK_RETRY_KEY);
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has("_chunk_retry")) {
        currentUrl.searchParams.delete("_chunk_retry");
        window.history.replaceState({}, "", currentUrl.toString());
      }
    } catch {
      // Storage/history may be unavailable in privacy-restricted browsers.
    }
    return module;
  } catch (error) {
    try {
      if (shouldRetryLazyChunkLoad({
        navigationStarted: documentNavigationStarted,
        retryUsed: Boolean(sessionStorage.getItem(CHUNK_RETRY_KEY)),
      })) {
        sessionStorage.setItem(CHUNK_RETRY_KEY, "1");
        const retryUrl = new URL(window.location.href);
        retryUrl.searchParams.set("_chunk_retry", String(Date.now()));
        window.location.replace(retryUrl.toString());
      }
    } catch {
      // Let ErrorBoundary handle the failure if recovery is unavailable.
    }
    throw error;
  }
});

