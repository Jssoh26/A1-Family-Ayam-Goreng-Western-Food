"use client";
// Privacy-conscious analytics: nothing is sent until the visitor accepts.
// No cookies are set; a random per-tab id lives in sessionStorage.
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

export const CONSENT_KEY = "a1_analytics_consent";

export function getConsent(): "granted" | "denied" | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

function visitorId(): string {
  try {
    let id = sessionStorage.getItem("a1_vid");
    if (!id) {
      id = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
      sessionStorage.setItem("a1_vid", id);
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
