"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LANG_TAG, LOCALES, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALE_NAMES, localePath, splitLocale, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cx } from "../ui/styles";

/** Short labels for the compact header button. */
const SHORT: Record<Locale, string> = { en: "EN", zh: "中文", ms: "BM", ta: "தமிழ்" };

function remember(locale: Locale) {
  // Only the language code; no identifier. Lax so it is sent on normal navigation.
  // English is the default, so choosing it removes the cookie instead.
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const maxAge = locale === "en" ? 0 : LOCALE_COOKIE_MAX_AGE;
  document.cookie = `${LOCALE_COOKIE}=${locale === "en" ? "" : locale}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

/** Same page (and query string, e.g. menu filters) in another language. */
function targetFor(locale: Locale, pathname: string, search = "", hash = "") {
  return localePath(locale, splitLocale(pathname).path) + search + hash;
}

function useSwitch() {
  const router = useRouter();
  return (e: React.MouseEvent<HTMLAnchorElement>, locale: Locale, after?: () => void) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let "open in new tab" work
    e.preventDefault();
    remember(locale);
    after?.();
    router.push(targetFor(locale, location.pathname, location.search, location.hash), { scroll: false });
  };
}

function Option({ l, current, pathname, onPick, className }: { l: Locale; current: Locale; pathname: string; onPick: (e: React.MouseEvent<HTMLAnchorElement>, l: Locale) => void; className?: string }) {
  return (
    <a href={targetFor(l, pathname)} hrefLang={LANG_TAG[l]} lang={LANG_TAG[l]} aria-current={l === current ? "true" : undefined}
      onClick={(e) => onPick(e, l)} className={className}>
      {LOCALE_NAMES[l]}
    </a>
  );
}

/** Compact button + list for the header. */
/** `light`: the header is white with dark text; otherwise dark with light text. Size and shape are identical. */
export function LanguageMenu({ className, light = false }: { className?: string; light?: boolean }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const pick = useSwitch();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey, true);
    wrap.current?.querySelector<HTMLAnchorElement>("a[aria-current]")?.focus();
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey, true); };
  }, [open]);

  // The name must hold what the button shows ("EN"), for people who steer by voice. In Chinese and Tamil the two are the same word.
  const name = LOCALE_NAMES[locale] === SHORT[locale] ? SHORT[locale] : `${LOCALE_NAMES[locale]}, ${SHORT[locale]}`;
  return (
    <div ref={wrap} className={cx("relative", className)}>
      <button ref={btn} type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}
        aria-label={`${t.lang.label}: ${name}. ${t.lang.choose}`}
        className={cx("inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold ring-1 transition-colors duration-300 sm:px-3",
          light ? "text-charcoal ring-charcoal/20 hover:bg-charcoal/5" : "text-cream ring-white/15 hover:bg-white/10",
          open && (light ? "bg-charcoal/5" : "bg-white/10"))}>
        <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="10" cy="10" r="7.5" /><path d="M2.5 10h15M10 2.5c2.2 2.3 3.2 4.8 3.2 7.5s-1 5.2-3.2 7.5c-2.2-2.3-3.2-4.8-3.2-7.5s1-5.2 3.2-7.5z" />
        </svg>
        {/* On the narrowest phones (under 360px) only the globe shows; the button's label still names the language. */}
        <span lang={LANG_TAG[locale]} className="max-[359px]:hidden">{SHORT[locale]}</span>
      </button>
      <ul id={listId} hidden={!open} aria-label={t.lang.choose}
        className="menu-pop absolute right-0 top-full z-50 mt-2 min-w-44 rounded-2xl bg-paper p-1.5 text-ink shadow-[var(--shadow-lift)] ring-1 ring-black/10">
        {LOCALES.map((l) => (
          <li key={l}>
            <Option l={l} current={locale} pathname={pathname} onPick={(e, x) => pick(e, x, () => setOpen(false))}
              className={cx("flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] font-semibold hover:bg-cream-deep focus-visible:bg-cream-deep focus-visible:outline-none",
                l === locale && "text-leaf-deep")} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Inline list, for the footer and the menu panel. No separators between the languages: the row wraps, and a "/" must not start a line. */
export function LanguageList({ className, listClassName = "gap-x-1 gap-y-1", linkClassName, activeClassName }: { className?: string; listClassName?: string; linkClassName?: string; activeClassName?: string }) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const pick = useSwitch();
  return (
    <nav aria-label={t.lang.choose} className={className}>
      <ul className={cx("flex flex-wrap items-center", listClassName)}>
        {LOCALES.map((l) => (
          <li key={l} className="flex items-center">
            <Option l={l} current={locale} pathname={pathname} onPick={pick} className={cx(linkClassName, l === locale && activeClassName)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
