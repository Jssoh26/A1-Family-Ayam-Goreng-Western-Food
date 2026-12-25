"use client";
import { useEffect, useRef } from "react";
import { OPENED_PREFIX } from "@/lib/browser-storage";
import { getConsent, track } from "./analytics";

// Reports that a dish's page was opened. The server decides whether it counts
// towards popularity (see src/lib/dish-opens.ts); this side only avoids
// sending obvious repeats:
// - once per page view (re-renders and React's development double-run are ignored);
// - not again for the same dish within 30 minutes in this browser tab;
// - only once the page is actually shown (not while prerendered in the background);
// - not from automated browsers (navigator.webdriver).
const REPEAT_MS = 30 * 60_000;

export function ItemViewTracker({ menuItemId }: { menuItemId: string }) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === menuItemId) return;
    sent.current = menuItemId;
    if (navigator.webdriver || getConsent() !== "granted") return;
    const send = () => {
      try {
        const key = OPENED_PREFIX + menuItemId;
        const last = Number(sessionStorage.getItem(key) ?? 0);
        if (Date.now() - last < REPEAT_MS) return;
        sessionStorage.setItem(key, String(Date.now()));
      } catch {
        /* storage blocked: the server still de-duplicates */
      }
      track("item_view", { menuItemId, eventKey: crypto.randomUUID() });
    };
    const doc = document as Document & { prerendering?: boolean };
    if (doc.prerendering) doc.addEventListener("prerenderingchange", send, { once: true });
    else send();
  }, [menuItemId]);
  return null;
}
