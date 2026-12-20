"use client";

import { GoogleAnalytics } from "@next/third-parties/google";
import { useEffect, useSyncExternalStore } from "react";
import { disableAnalytics, readAnalyticsConsent, subscribeToConsent } from "@/lib/legal/analytics-consent";

export function ConsentedAnalytics({ analyticsId }: { analyticsId: string }) {
  const choice = useSyncExternalStore(subscribeToConsent, readAnalyticsConsent, () => null);
  useEffect(() => { disableAnalytics(analyticsId, choice !== "accepted"); }, [analyticsId, choice]);
  // Do not load Google's script or send cookieless analytics before consent.
  return analyticsId && choice === "accepted" ? <GoogleAnalytics gaId={analyticsId} /> : null;
}
