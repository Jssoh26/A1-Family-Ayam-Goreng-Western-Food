"use client";
import { CONSENT_KEY, OPENED_PREFIX, VISIT_KEY } from "@/lib/browser-storage";

// Privacy-conscious analytics: nothing is sent until the visitor accepts.
// No cookies are set; a random per-tab id lives in sessionStorage.
// The visitor's answer lives in one place (localStorage). Two things can change it, and both follow it at once: the notice on the first
// visit (ConsentBanner) and "Your choices" in the Privacy Policy (AnalyticsChoice).
export type EventType =
  | "page_view" | "menu_impression" | "item_view" | "item_click" | "category_select" | "menu_search"
  | "featured_click" | "promotion_view" | "promotion_click" | "promotion_code_copy" | "outlet_select"
  | "directions_click" | "call_click" | "contact_click" | "social_click" | "order_click" | "enquiry_submit"
  | "experiment_impression" | "experiment_click";

export interface EventData {
  menuItemId?: string; categoryId?: string; outletId?: string; promotionId?: string;
  experimentId?: string; variant?: string; searchTerm?: string;
  /** Random id for one dish-page view, so a re-sent event is never counted twice. */
  eventKey?: string;
}

export type Consent = "granted" | "denied";

/** null: not asked yet, or this browser refuses to remember. Either way nothing is counted. */
export function getConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

/** Remembers the answer, in this browser only. "denied" also erases the random number and the dishes noted in this tab. */
export function setConsent(answer: Consent) {
  try {
    localStorage.setItem(CONSENT_KEY, answer);
  } catch {
    /* not remembered: nothing is counted, and the notice will ask again next time */
  }
  if (answer === "denied") {
    try {
      for (const key of Object.keys(sessionStorage)) if (key === VISIT_KEY || key.startsWith(OPENED_PREFIX)) sessionStorage.removeItem(key);
    } catch {
      /* storage blocked: there is nothing in it */
    }
  }
  listeners.forEach((l) => l());
}

/** For useSyncExternalStore: tells when the answer changes, here or in another tab. */
export function subscribeConsent(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function visitorId(): string {
  try {
    let id = sessionStorage.getItem(VISIT_KEY);
    if (!id) {
      id = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
      sessionStorage.setItem(VISIT_KEY, id);
    }
    return id;
  } catch {
    return "anonymous0";
  }
}

export function track(type: EventType, data: EventData = {}) {
  if (typeof window === "undefined" || getConsent() !== "granted") return;
  try {
    const w = window.innerWidth;
    const body = JSON.stringify({
      type, ...data, visitorId: visitorId(), path: location.pathname,
      referrer: document.referrer ? new URL(document.referrer).host : null,
      device: w < 640 ? "mobile" : w < 1024 ? "tablet" : "desktop",
    });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/events", blob)) {
      void fetch("/api/events", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    /* analytics must never break the page */
  }
}
