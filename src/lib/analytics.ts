"use client";

const ANALYTICS_API_BASE =
  process.env.NEXT_PUBLIC_ADMIN_API_BASE_URL || "http://localhost:8084";

const VISITOR_KEY = "ananga_vid";
const SESSION_KEY = "ananga_sid";
const SESSION_TS_KEY = "ananga_sid_ts";
const SESSION_STARTED_KEY = "ananga_sid_started";
const GEO_KEY = "ananga_geo";
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes per requirements

export type AnalyticsEventType =
  | "SITE_VISIT"
  | "SESSION_START"
  | "PRODUCT_VIEW"
  | "PRODUCT_CLICK"
  | "ADD_TO_CART"
  | "CHECKOUT_STARTED"
  | "PURCHASE_COMPLETED"
  | "REFUND"
  | "CANCELLATION";

export type VisitorLocation = {
  country: string;
  state: string;
  city: string;
};

export type TrackEventInput = {
  eventType: AnalyticsEventType;
  productId?: number | null;
  categoryCode?: string | null;
  orderId?: number | null;
  quantity?: number | null;
  amount?: number | null;
  placement?: string | null;
  metadata?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
};

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getVisitorId(): string {
  if (typeof window === "undefined") return "srv";
  let vid = window.localStorage.getItem(VISITOR_KEY);
  if (!vid) {
    vid = makeId("v");
    window.localStorage.setItem(VISITOR_KEY, vid);
  }
  return vid;
}

function getOrRotateSession(): { sessionId: string; isNew: boolean } {
  if (typeof window === "undefined") return { sessionId: "srv", isNew: false };
  const now = Date.now();
  const existing = window.sessionStorage.getItem(SESSION_KEY);
  const lastTs = Number(window.sessionStorage.getItem(SESSION_TS_KEY) || "0");

  if (!existing || !lastTs || now - lastTs > SESSION_TIMEOUT_MS) {
    const sid = makeId("s");
    window.sessionStorage.setItem(SESSION_KEY, sid);
    window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
    window.sessionStorage.removeItem(SESSION_STARTED_KEY);
    return { sessionId: sid, isNew: true };
  }

  window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
  return { sessionId: existing, isNew: false };
}

function detectDeviceType(): string {
  if (typeof navigator === "undefined") return "DESKTOP";
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "TABLET";
  if (/mobi|android|iphone/.test(ua)) return "MOBILE";
  return "DESKTOP";
}

async function resolveVisitorLocation(): Promise<VisitorLocation> {
  if (typeof window === "undefined") {
    return { country: "India", state: "Unknown", city: "Unknown" };
  }
  try {
    const cached = window.sessionStorage.getItem(GEO_KEY);
    if (cached) {
      return JSON.parse(cached) as VisitorLocation;
    }
  } catch {
    /* ignore */
  }

  const fallback: VisitorLocation = {
    country: "India",
    state: "Unknown",
    city: "Unknown",
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);
    const res = await fetch("https://ipapi.co/json/", { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      const loc: VisitorLocation = {
        country: String(data?.country_name || "India").slice(0, 80),
        state: String(data?.region || "Unknown").slice(0, 80),
        city: String(data?.city || "Unknown").slice(0, 80),
      };
      window.sessionStorage.setItem(GEO_KEY, JSON.stringify(loc));
      return loc;
    }
  } catch {
    /* non-blocking fallback */
  }

  try {
    window.sessionStorage.setItem(GEO_KEY, JSON.stringify(fallback));
  } catch {
    /* ignore */
  }
  return fallback;
}

function getCachedLocation(): VisitorLocation {
  const fallback: VisitorLocation = {
    country: "India",
    state: "Unknown",
    city: "Unknown",
  };
  if (typeof window === "undefined") return fallback;
  try {
    const cached = window.sessionStorage.getItem(GEO_KEY);
    if (cached) {
      return JSON.parse(cached) as VisitorLocation;
    }
  } catch {
    /* ignore */
  }
  return fallback;
}

export function trackEvent(input: TrackEventInput): void {
  if (typeof window === "undefined") return;
  // Exclude internal admin dashboard traffic from storefront analytics
  if (window.location.pathname.startsWith("/admin")) return;

  const visitorId = getVisitorId();
  const { sessionId } = getOrRotateSession();
  const eventId = makeId("evt");
  const pagePath = window.location.pathname.slice(0, 255);
  const referrer = document.referrer ? document.referrer.slice(0, 255) : null;
  const deviceType = detectDeviceType();
  const cachedGeo = getCachedLocation();

  const geo =
    input.city || input.state || input.country
      ? {
          country: input.country || cachedGeo.country || "India",
          state: input.state || cachedGeo.state || "Unknown",
          city: input.city || cachedGeo.city || "Unknown",
        }
      : cachedGeo;

  // Dispatch immediately with keepalive so clicks before navigation are never lost
  try {
    void fetch(`${ANALYTICS_API_BASE}/api/analytics/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        eventId,
        eventType: input.eventType,
        visitorId,
        sessionId,
        productId: input.productId ?? null,
        categoryCode: input.categoryCode ?? null,
        orderId: input.orderId ?? null,
        quantity: input.quantity ?? null,
        amount: input.amount ?? null,
        placement: input.placement ?? null,
        pagePath,
        referrer,
        deviceType,
        country: geo.country,
        state: geo.state,
        city: geo.city,
        metadata: input.metadata ?? null,
      }),
    }).catch(() => {});
  } catch {
    /* Analytics must never block or throw into storefront UI */
  }
}

export function ensureSessionStarted(): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname.startsWith("/admin")) return;

  const { sessionId, isNew } = getOrRotateSession();
  const alreadyStarted = window.sessionStorage.getItem(SESSION_STARTED_KEY);
  if (isNew || alreadyStarted !== sessionId) {
    window.sessionStorage.setItem(SESSION_STARTED_KEY, sessionId);
    void (async () => {
      const geo = await resolveVisitorLocation();
      trackEvent({
        eventType: "SESSION_START",
        placement: "storefront",
        country: geo.country,
        state: geo.state,
        city: geo.city,
      });
    })();
  }
}
