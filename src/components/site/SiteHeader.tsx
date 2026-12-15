"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { splitLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { scrollPageTo } from "@/lib/page-scroll";
import { cx } from "../ui/styles";
import { FacebookIcon, InstagramIcon } from "./Icons";
import { LanguageList, LanguageMenu } from "./LanguageSelector";
import { subscribeScroll } from "./scroll-engine";

const NAV = [
  { href: "/menu", key: "menu" },
  { href: "/our-story", key: "story" },
  { href: "/outlets", key: "outlets" },
  { href: "/promotions", key: "promotions" },
  { href: "/reviews", key: "reviews" },
  { href: "/contact", key: "contact" },
] as const;

/** Scroll distance (px) at which the bar turns dark, and the smaller one at which it turns white again (the gap avoids flicker). */
const DARK_AT = 64;
const LIGHT_AT = 24;
/** How long (ms) a page change the visitor asked for counts as "still on its way" when they then press the logo. */
const ON_ITS_WAY_MS = 5000;

/**
 * Public navigation. At the top of the page it is white with dark text; once the page
 * is scrolled it fades to the dark bar with light text. ONLY colours change: the
 * height, logo, name, links, language button and menu button keep exactly the same
 * size and position in both states, so nothing jumps and nothing below moves.
 * Inline links show on wide screens; everywhere there is a menu button that opens a
 * panel (closes on outside click, Escape, or choosing a link).
 */
export function SiteHeader({ instagram, facebook }: { instagram?: string | null; facebook?: string | null }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const { t, href } = useI18n();
  const path = splitLocale(pathname).path;
  const nav = NAV.map((n) => ({ href: href(n.href), base: n.href, label: t.nav.items[n.key].label, note: t.nav.items[n.key].note }));
  const headerRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Close the menu whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  const close = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  // A page the visitor asked for can still be on its way when they press the logo: the page they are on stays up until the next one is
  // ready. `askedAt` is when they last pressed a link to another page; it is cleared once a page has arrived or the logo has taken over.
  const askedAt = useRef(0);
  useEffect(() => { askedAt.current = 0; }, [pathname]);
  useEffect(() => {
    // On the window, so it runs after the router has seen the click: a link the router is taking somewhere has had its own jump cancelled by then.
    const note = (e: MouseEvent) => {
      if (!e.defaultPrevented || !(e.target instanceof Element)) return;
      const a = e.target.closest<HTMLAnchorElement>("a[href]");
      if (a && a.origin === window.location.origin && a.pathname !== window.location.pathname) askedAt.current = performance.now();
    };
    window.addEventListener("click", note);
    return () => window.removeEventListener("click", note);
  }, []);

  /**
   * The logo always means "home, from the top". On another page the link navigates to this language's home page (`href("/")`, so
   * "/zh" for Chinese) and Next.js opens it at the top. Already on the home page, a link to the same address would not scroll at all
   * (Next.js keeps the position of a page that is still in view), so the click glides up instead, with no new history entry and
   * without a leftover #section in the address. New-tab and new-window clicks are left to the browser.
   * One exception on the home page: if a move to another page was asked for a moment ago and has not arrived, "home" now means "not
   * that page". The link is then left to go through (the router drops the earlier move for it, as it does for any link to the home
   * page) while the page glides up, so the last thing the visitor pressed wins.
   */
  const onLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    close();
    if (path !== "/") return;
    if (askedAt.current && performance.now() - askedAt.current < ON_ITS_WAY_MS) {
      askedAt.current = 0;
      scrollPageTo(0);
      return;
    }
    e.preventDefault();
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    scrollPageTo(0);
  };

  useEffect(() => {
    let dark = false; // mirrors `scrolled`; the two thresholds give the bar some hysteresis so it never flickers
    return subscribeScroll(() => {
      const y = window.scrollY;
      const next = dark ? y > LIGHT_AT : y > DARK_AT;
      if (next === dark) return;
      return () => { dark = next; setScrolled(next); };
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!headerRef.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(true); } };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    // Move focus into the panel for keyboard and screen-reader users.
    // (Wait a frame: the panel is still "invisible" at the very start of its fade-in and can't take focus yet.)
    const focusTimer = setTimeout(() => panelRef.current?.querySelector<HTMLAnchorElement>("a[href]")?.focus({ preventScroll: true }), 40);
    // On small screens the panel covers the page: stop the page scrolling behind it.
    const small = window.matchMedia("(max-width: 1023px)").matches;
    if (small) document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close]);

  const isActive = (base: string) => path === base || path.startsWith(base + "/");
  /** The language links with their label: shown at the top of the panel on portrait phones, at the bottom everywhere else. */
  const languages = (
    <>
      <span>{t.lang.label}</span>
      <LanguageList linkClassName="inline-flex min-h-10 pointer-coarse:min-h-11 items-center rounded-full px-3 font-semibold text-cream hover:bg-white/10" activeClassName="bg-yolk text-charcoal hover:bg-yolk" />
    </>
  );
  // The panel is dark, so the bar is dark while it is open.
  const dark = scrolled || open;

  return (
    <header ref={headerRef} data-theme={dark ? "dark" : "light"}
      className={cx("sticky top-0 z-40 transition-[background-color,color,box-shadow] duration-300 ease-out",
        dark ? "bg-charcoal/95 text-cream shadow-[0_8px_30px_-12px_rgb(0_0_0/0.55)] backdrop-blur-md" : "bg-white text-charcoal shadow-[0_1px_0_0_rgb(29_26_22/0.08)]")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-yolk focus:px-3 focus:py-2 focus:text-charcoal">{t.common.skipToContent}</a>
      <div className="safe-x mx-auto flex h-16 max-w-7xl items-center gap-2 sm:h-[4.5rem] sm:gap-4">
        {/* The resting look is unchanged. Hover (mouse) and keyboard focus: the badge tilts and swells a little and an underline grows under the name, like the links beside it. Press (touch or mouse): the whole logo dips slightly; the browser's grey tap flash is switched off because that dip is the feedback. */}
        <Link href={href("/")} onClick={onLogoClick} aria-label={t.common.homeAria}
          className="group flex min-h-11 min-w-0 flex-1 origin-left items-center gap-2.5 transition-[scale] duration-150 [-webkit-tap-highlight-color:transparent] active:scale-[0.97] sm:flex-none sm:gap-3">
          <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={44} height={44} priority
            className={cx("size-10 shrink-0 rounded-full ring-2 transition-[rotate,scale,--tw-ring-color] duration-300 max-[359px]:size-9 sm:size-11 group-hover:rotate-[-6deg] group-hover:scale-105", dark ? "ring-yolk/70" : "ring-yolk-deep")} />
          {/* The full name: one line in one style (font, weight, size, colour) at every width. Its size comes from the room the bar leaves it (see .brand-box). The underline is a pseudo-element, so it never changes the name's size or position. */}
          <span className="brand-box">
            <span className="brand-name relative font-display font-bold tracking-tight after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-current after:transition-[scale] after:duration-300 group-hover:after:scale-x-100 group-focus-visible:after:scale-x-100">A1 Family Ayam Goreng &amp; Western Food</span>
          </span>
        </Link>

        {/* Inline links on wide screens. They stay in place and keep their size when the bar changes colour. */}
        <nav aria-label={t.nav.main} className="ml-auto hidden xl:block">
          <ul className="flex items-center gap-0.5">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={isActive(n.base) ? "page" : undefined}
                  className={cx("nav-link relative rounded-full px-3 py-2 pointer-coarse:py-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-300",
                    isActive(n.base) ? "bg-yolk text-charcoal"
                      : dark ? "text-cream/85 hover:bg-white/10 hover:text-cream" : "text-charcoal/80 hover:bg-charcoal/5 hover:text-charcoal")}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Portrait phones give the whole bar to the name: there the language list is in the menu panel instead. */}
        <LanguageMenu light={!dark} className="ml-auto shrink-0 max-[480px]:hidden xl:ml-2" />
        <button ref={buttonRef} type="button"
          className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full ring-1 transition-colors duration-300",
            open ? "bg-yolk text-charcoal ring-yolk hover:bg-yolk"
              : dark ? "text-cream ring-white/15 hover:bg-white/10" : "text-charcoal ring-charcoal/20 hover:bg-charcoal/5")}
          aria-expanded={open} aria-controls="site-menu" aria-label={open ? t.nav.close : t.nav.open}
          onClick={() => setOpen((v) => !v)}>
          <span className="relative block h-3.5 w-5" aria-hidden>
            {/* The outer bars glide to the middle while they turn (translate + rotate, both on the compositor), so the icon morphs into the cross instead of jumping. Resting positions are unchanged. */}
            <span className={cx("absolute left-0 top-0 h-0.5 w-5 rounded bg-current transition-transform duration-300", open && "translate-y-1.5 rotate-45")} />
            <span className={cx("absolute left-0 top-1.5 h-0.5 w-5 rounded bg-current transition-opacity duration-200", open && "opacity-0")} />
            <span className={cx("absolute left-0 top-3 h-0.5 w-5 rounded bg-current transition-transform duration-300", open && "-translate-y-1.5 -rotate-45")} />
          </span>
        </button>
      </div>

      {/* The menu panel (both states, all screen sizes). */}
      <div ref={panelRef} id="site-menu" role="region" aria-label={t.nav.panel} inert={!open || undefined}
        className={cx("absolute inset-x-0 top-full origin-top border-t border-white/10 bg-charcoal shadow-2xl transition-[opacity,translate,visibility] duration-300",
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0")}>
        <div className="safe-x mx-auto max-h-[calc(100dvh-4rem)] max-w-7xl overflow-y-auto pt-3 pb-6 sm:pt-5 sm:pb-8">
          {/* Portrait phones (under 480px): the bar has no room for the language button, so the list is the first thing in the panel
              (at the bottom it could sit under the analytics notice on a short screen). From 480px the button is in the bar and the list is at the bottom.
              The "/" separators are hidden here: the row wraps on a narrow screen and a separator must not start a line. */}
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/10 pb-3 text-sm text-cream/70 min-[480px]:hidden [&_li>span]:hidden">{languages}</div>
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3 lg:gap-2">
            {nav.map((n, i) => (
              <li key={n.href} style={{ transitionDelay: open ? `${60 + i * 35}ms` : "0ms" }}
                className={cx("transition-[opacity,translate] duration-300", open ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0")}>
                <Link href={n.href} onClick={() => close()} aria-current={isActive(n.base) ? "page" : undefined}
                  className={cx("group flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition-colors",
                    isActive(n.base) ? "bg-yolk text-charcoal" : "text-cream hover:bg-white/8")}>
                  <span>
                    <span className="block font-display text-xl font-bold">{n.label}</span>
                    <span className={cx("block text-sm", isActive(n.base) ? "text-charcoal/75" : "text-cream/60")}>{n.note}</span>
                  </span>
                  <span aria-hidden className="text-xl transition-transform duration-200 group-hover:translate-x-1">→</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/10 pt-5 text-sm text-cream/70 max-[480px]:hidden">{languages}</div>
          {(instagram || facebook) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-cream/70">
              <span>{t.common.followUs}</span>
              {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" onClick={() => close()} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-cream transition-[background-color,color,translate] duration-300 hover:-translate-y-0.5 hover:bg-yolk hover:text-charcoal" aria-label={t.common.instagramAria}><InstagramIcon /></a>}
              {facebook && <a href={facebook} target="_blank" rel="noopener noreferrer" onClick={() => close()} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-cream transition-[background-color,color,translate] duration-300 hover:-translate-y-0.5 hover:bg-yolk hover:text-charcoal" aria-label={t.common.facebookAria}><FacebookIcon /></a>}
            </div>
          )}
        </div>
      </div>
      {/* Dim the page behind the open menu (click to close). */}
      <div aria-hidden onClick={() => close()}
        className={cx("fixed inset-x-0 top-16 bottom-0 -z-10 bg-charcoal/40 transition-opacity duration-300 sm:top-[4.5rem]", open ? "opacity-100" : "pointer-events-none opacity-0")} />
    </header>
  );
}
