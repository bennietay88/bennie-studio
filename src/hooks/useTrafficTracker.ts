import { useEffect, useRef } from "react";
import { useLocation, useParams } from "react-router-dom";
import { generateId } from "@/src/lib/utils";
import { trackPinterestPageVisit } from "@/src/lib/pinterestTracking";
import {
  hasPlatformTrackingConsent,
  TRACKING_CONSENT_CHANGE_EVENT,
} from "@/src/lib/trackingConsent";

type TrafficTrackerOptions = {
  settings?: { salesCookieBannerEnabled?: boolean } | null;
  privateRoutePrefixes?: string[];
};

function isPrivateRoute(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) =>
    pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`),
  );
}

export function useTrafficTracker({
  settings,
  privateRoutePrefixes = [],
}: TrafficTrackerOptions = {}) {
  const location = useLocation();
  const params = useParams();
  const lastAnalyticsPath = useRef<string | null>(null);
  const lastMarketingPath = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const { pathname } = location;
    const privateRoute = isPrivateRoute(pathname, privateRoutePrefixes);

    const trackPageView = async () => {
      try {
        if (cancelled) return;
        let visitorId = localStorage.getItem("bt_visitor_id");
        if (!visitorId) {
          visitorId = generateId();
          localStorage.setItem("bt_visitor_id", visitorId);
        }

        let sessionId = sessionStorage.getItem("bt_session_id");
        if (!sessionId) {
          sessionId = generateId();
          sessionStorage.setItem("bt_session_id", sessionId);
        }

        const { supabase } = await import("@/src/lib/supabase");
        if (cancelled) return;
        await supabase.from("page_views").insert({
          visitor_id: visitorId,
          session_id: sessionId,
          page_path: pathname,
          referrer: document.referrer || null,
          user_agent: navigator.userAgent,
          business_id: params.businessId || null,
        });
      } catch (error) {
        console.warn("Traffic tracking failed:", error);
      }
    };

    const trackWithCurrentConsent = () => {
      if (cancelled || privateRoute) return;

      const marketingAllowed = hasPlatformTrackingConsent(
        "marketing",
        settings?.salesCookieBannerEnabled !== false,
      );
      if (marketingAllowed && lastMarketingPath.current !== pathname) {
        lastMarketingPath.current = pathname;
        trackPinterestPageVisit(pathname, marketingAllowed);
      }

      if (
        hasPlatformTrackingConsent(
          "analytics",
          settings?.salesCookieBannerEnabled !== false,
        ) &&
        lastAnalyticsPath.current !== pathname
      ) {
        lastAnalyticsPath.current = pathname;
        void trackPageView();
      }
    };

    const scheduler = window.requestIdleCallback || ((callback: IdleRequestCallback) => window.setTimeout(callback, 1200));
    const cancelScheduler = window.cancelIdleCallback || window.clearTimeout;
    const handle = scheduler(trackWithCurrentConsent);
    window.addEventListener(TRACKING_CONSENT_CHANGE_EVENT, trackWithCurrentConsent);
    window.addEventListener("storage", trackWithCurrentConsent);

    return () => {
      cancelled = true;
      cancelScheduler(handle as any);
      window.removeEventListener(TRACKING_CONSENT_CHANGE_EVENT, trackWithCurrentConsent);
      window.removeEventListener("storage", trackWithCurrentConsent);
    };
  }, [
    location.pathname,
    params.businessId,
    privateRoutePrefixes,
    settings?.salesCookieBannerEnabled,
  ]);
}
