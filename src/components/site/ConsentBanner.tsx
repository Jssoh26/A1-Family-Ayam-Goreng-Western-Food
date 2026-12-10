"use client";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { CONSENT_KEY, getConsent, track } from "./analytics";
import { button } from "../ui/styles";

export function ConsentBanner() {
  // Read the stored choice from localStorage without a hydration mismatch:
  // the server snapshot ("ssr") never shows the banner.
  const stored = useSyncExternalStore(subscribeStorage, getConsent, () => "ssr" as const);
  const [dismissed, setDismissed] = useState(false);
  const show = stored === null && !dismissed;
  const pathname = usePathname();
  useEffect(() => {
    track("page_view");
  }, [pathname]);
  if (!show) return null;
  const choose = (v: "granted" | "denied") => {
    try {
      localStorage.setItem(CONSENT_KEY, v);
    } catch {}
    setDismissed(true);
    if (v === "granted") track("page_view");
  };
  return (
    <div role="dialog" aria-live="polite" aria-label="Analytics consent" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-2xl border border-line bg-paper p-4 shadow-[var(--shadow-lift)] safe-bottom sm:p-5">
      <p className="text-sm text-ink">
        We&apos;d like to count anonymous visits and menu clicks to learn which dishes people are interested in. No cookies, no
        names or emails — just anonymous counts. See our <Link className="underline" href="/privacy">Privacy Policy</Link>.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button("primary", "sm")} onClick={() => choose("granted")}>Allow anonymous analytics</button>
        <button className={button("outline", "sm")} onClick={() => choose("denied")}>No thanks</button>
      </div>
    </div>
  );
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
