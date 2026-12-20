export const CONSENT_KEY = "athimart.analytics-consent.v1";
export const CONSENT_EVENT = "athimart:privacy-choice";
export const CONSENT_LIFETIME = 180 * 24 * 60 * 60 * 1000;
export type AnalyticsChoice = "accepted" | "rejected";
let temporaryRejection = false;

export function parseAnalyticsConsent(raw: string | null, now = Date.now()): AnalyticsChoice | null {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (saved?.version !== 1 || !Number.isFinite(saved.savedAt) ||
        saved.savedAt > now || now - saved.savedAt >= CONSENT_LIFETIME) return null;
    return saved.choice === "accepted" || saved.choice === "rejected" ? saved.choice : null;
  } catch { return null; }
}

export function readAnalyticsConsent(): AnalyticsChoice | null {
  if (temporaryRejection) return "rejected";
  try { return parseAnalyticsConsent(window.localStorage.getItem(CONSENT_KEY)); }
  catch { return null; }
}

export function saveAnalyticsConsent(choice: AnalyticsChoice): boolean {
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: 1, choice, savedAt: Date.now() }));
    temporaryRejection = false;
    window.dispatchEvent(new Event(CONSENT_EVENT));
    return true;
  } catch {
    // A blocked/full storage area must never turn an attempted opt-out into consent.
    try { window.localStorage.removeItem(CONSENT_KEY); } catch { /* Storage may be entirely unavailable. */ }
    temporaryRejection = true;
    window.dispatchEvent(new Event(CONSENT_EVENT));
    return false;
  }
}

export function subscribeToConsent(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CONSENT_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CONSENT_EVENT, callback);
  };
}

export function disableAnalytics(analyticsId: string, disabled: boolean) {
  if (analyticsId) {
    (window as unknown as Record<string, unknown>)[`ga-disable-${analyticsId}`] = disabled;
  }
}

export function clearAnalyticsCookies() {
  const host = window.location.hostname;
  const domains = ["", ...host.split(".").map((_, i, parts) => parts.slice(i).join("."))];
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.trim().split("=")[0];
    if (!/^(_ga(?:_|$)|_gid$|_gat(?:_|$))/.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/;${domain ? ` domain=${domain};` : ""} SameSite=Lax`;
    }
  }
}
