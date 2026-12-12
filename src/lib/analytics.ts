"use client";

const SESSION_KEY = "hh_analytics_sid";

let locationSlug: string | undefined;

export function setAnalyticsLocation(slug: string) {
  locationSlug = slug;
}

function sessionId() {
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `s_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

/** Fire-and-forget usage event for Insights. */
export function track(
  name: string,
  meta?: Record<string, string | number | boolean | null | undefined>,
) {
  if (typeof window === "undefined") return;
  const payload = {
    name,
    path: window.location.pathname,
    sessionId: sessionId(),
    locationSlug,
    meta: meta
      ? Object.fromEntries(
          Object.entries(meta).filter(([, v]) => v !== undefined),
        )
      : undefined,
  };

  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/analytics/track", blob);
      return;
    }
  } catch {
    // fall through
  }

  void fetch("/api/analytics/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
