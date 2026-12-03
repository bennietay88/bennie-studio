export const SALES_CONSENT_KEY = "bt_sales_cookie_consent";
export const SALES_CONSENT_VERSION = "uk-sales-consent-v1";
export const TRACKING_CONSENT_CHANGE_EVENT = "bt:tracking-consent-change";

export type OptionalTrackingCategory = "analytics" | "marketing";

export type SalesTrackingConsent = {
  necessary?: boolean;
  functional?: boolean;
  analytics: boolean;
  marketing: boolean;
  timestamp?: string;
  version: string;
};

type StoredConsentResult = {
  consent: SalesTrackingConsent | null;
  storageReadable: boolean;
};

type PlatformTrackingContext = {
  cookieBannerEnabled: boolean;
  consent: SalesTrackingConsent | null;
};

let platformContext: PlatformTrackingContext = {
  cookieBannerEnabled: true,
  consent: null,
};

export function shouldAllowOptionalTracking(
  category: OptionalTrackingCategory,
  consent: SalesTrackingConsent | null | undefined,
  cookieBannerEnabled = true,
): boolean {
  if (!cookieBannerEnabled) return true;
  return consent?.version === SALES_CONSENT_VERSION && consent[category] === true;
}

function readStoredConsent(
  storage?: Pick<Storage, "getItem">,
): StoredConsentResult {
  try {
    const source = storage || (typeof window !== "undefined" ? window.localStorage : null);
    if (!source) return { consent: null, storageReadable: false };
    const raw = source.getItem(SALES_CONSENT_KEY);
    if (!raw) return { consent: null, storageReadable: true };
    // Invalid stored JSON is a readable but invalid choice, not unavailable storage.
    let value: any;
    try { value = JSON.parse(raw); } catch { return { consent: null, storageReadable: true }; }
    const consent = value?.version === SALES_CONSENT_VERSION &&
      typeof value?.analytics === "boolean" &&
      typeof value?.marketing === "boolean"
      ? value as SalesTrackingConsent
      : null;
    return { consent, storageReadable: true };
  } catch {
    return { consent: null, storageReadable: false };
  }
}

export function readSalesTrackingConsent(
  storage?: Pick<Storage, "getItem">,
): SalesTrackingConsent | null {
  return readStoredConsent(storage).consent;
}

export function setPlatformTrackingContext(input: {
  cookieBannerEnabled: boolean;
  consent: SalesTrackingConsent | null;
}): void {
  platformContext = input;
}

export function hasPlatformTrackingConsent(
  category: OptionalTrackingCategory,
  cookieBannerEnabled = platformContext.cookieBannerEnabled,
): boolean {
  const stored = readStoredConsent();
  const consent = stored.storageReadable ? stored.consent : platformContext.consent;
  return shouldAllowOptionalTracking(
    category,
    consent,
    cookieBannerEnabled,
  );
}

export function notifyTrackingConsentChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(TRACKING_CONSENT_CHANGE_EVENT));
}
