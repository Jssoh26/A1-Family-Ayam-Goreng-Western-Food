"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { around } from "@/i18n/messages";
import { CONSENT_KEY, getConsent, track } from "./analytics";
import { button } from "../ui/styles";

export function ConsentBanner() {
  // Read the stored choice from localStorage without a hydration mismatch:
  // the server snapshot ("ssr") never shows the banner.
  const stored = useSyncExternalStore(subscribeStorage, getConsent, () => "ssr" as const);
  const [dismissed, setDismissed] = useState(false);
  const show = stored === null && !dismissed;
  const pathname = usePathname();
  const { t, href } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    track("page_view");
  }, [pathname]);
  // The notice lies over the bottom of the screen, where the footer's last line ends up. Its height is given to the stylesheet, which
  // keeps that much room free below the footer for as long as the notice is open (globals.css, --notice-h).
  useEffect(() => {
    const el = box.current;
    if (!show || !el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--notice-h", `${el.offsetHeight + 24}px`));
    observer.observe(el);
    return () => { observer.disconnect(); root.style.removeProperty("--notice-h"); };
  }, [show]);
  if (!show) return null;
  const choose = (v: "granted" | "denied") => {
    try {
      localStorage.setItem(CONSENT_KEY, v);
    } catch {}
    setDismissed(true);
    if (v === "granted") track("page_view");
  };
  return (
    <div ref={box} role="dialog" aria-live="polite" aria-label={t.consent.label} className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-2xl border border-line bg-paper p-4 shadow-[var(--shadow-lift)] safe-bottom sm:p-5">
      <p className="text-sm text-ink">
        {around(t.consent.text, "privacy")[0]}<Link className="underline" href={href("/privacy")}>{t.consent.privacy}</Link>{around(t.consent.text, "privacy")[1]}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button("primary", "sm")} onClick={() => choose("granted")}>{t.consent.allow}</button>
        <button className={button("outline", "sm")} onClick={() => choose("denied")}>{t.consent.deny}</button>
      </div>
    </div>
  );
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
