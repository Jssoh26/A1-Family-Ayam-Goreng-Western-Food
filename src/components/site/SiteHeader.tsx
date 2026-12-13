"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { splitLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cx } from "../ui/styles";
import { FacebookIcon, InstagramIcon } from "./Icons";
import { LanguageList, LanguageMenu } from "./LanguageSelector";

const NAV = [
  { href: "/menu", key: "menu" },
  { href: "/our-story", key: "story" },
  { href: "/outlets", key: "outlets" },
  { href: "/promotions", key: "promotions" },
  { href: "/reviews", key: "reviews" },
  { href: "/contact", key: "contact" },
] as const;

/** Scroll distance (px) at which the bar collapses, and the smaller one at which it expands again (avoids flicker). */
const COLLAPSE_AT = 96;
const EXPAND_AT = 40;

/**
 * Public navigation with two states:
 * - expanded (top of the page, wide screens): logo, links and a menu button;
 * - collapsed (after scrolling, and always on small screens): logo and menu button only.
 * The bar keeps the same height in both states, so nothing below it moves. The menu
 * button opens a panel that closes on outside click, Escape, or choosing a link.
 */
export function SiteHeader({ instagram, facebook }: { instagram?: string | null; facebook?: string | null }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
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

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        setCollapsed((c) => (c ? y > EXPAND_AT : y > COLLAPSE_AT));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); };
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

  return (
    <header ref={headerRef} data-collapsed={collapsed || undefined}
      className={cx("sticky top-0 z-40 transition-[background-color,box-shadow] duration-300",
        collapsed || open ? "bg-charcoal/95 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.55)] backdrop-blur-md" : "bg-charcoal")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-yolk focus:px-3 focus:py-2 focus:text-charcoal">{t.common.skipToContent}</a>
      <div className="safe-x mx-auto flex h-16 max-w-6xl items-center gap-2 sm:h-[4.5rem] sm:gap-4">
        <Link href={href("/")} className="group flex min-w-0 shrink items-center gap-2 text-cream min-[400px]:gap-3" aria-label={t.common.homeAria}>
          <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={44} height={44} priority
            className={cx("rounded-full ring-2 ring-yolk/70 transition-transform max-[359px]:size-9 duration-300 group-hover:rotate-[-6deg]", collapsed && "scale-90")} />
          <span className={cx("origin-left leading-tight transition-transform duration-300", collapsed && "scale-95")}>
            <span className="block font-display text-lg font-bold tracking-tight max-[359px]:text-base">A1 Family</span>
            <span className="block whitespace-nowrap text-[0.62rem] uppercase tracking-[0.06em] text-yolk max-[359px]:tracking-normal min-[400px]:text-[0.7rem] min-[400px]:tracking-[0.18em]" lang="ms">Ayam Goreng &amp; Western</span>
          </span>
        </Link>

        {/* Expanded state only: inline links (wide screens). Hidden and inert when collapsed, so they can't be tabbed to. */}
        <nav aria-label={t.nav.main} inert={collapsed || undefined} aria-hidden={collapsed || undefined}
          className={cx("ml-auto hidden transition-[opacity,transform] duration-300 lg:block",
            collapsed ? "pointer-events-none -translate-y-1 opacity-0" : "opacity-100")}>
          <ul className="flex items-center gap-1">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={isActive(n.base) ? "page" : undefined}
                  className={cx("rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                    isActive(n.base) ? "bg-yolk text-charcoal" : "text-cream/85 hover:bg-white/10 hover:text-cream")}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <LanguageMenu className="ml-auto shrink-0 lg:ml-2" />
        <button ref={buttonRef} type="button"
          className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full text-cream ring-1 ring-white/15 transition-colors hover:bg-white/10",
            open && "bg-yolk text-charcoal ring-yolk hover:bg-yolk")}
          aria-expanded={open} aria-controls="site-menu" aria-label={open ? t.nav.close : t.nav.open}
          onClick={() => setOpen((v) => !v)}>
          <span className="relative block h-3.5 w-5" aria-hidden>
            <span className={cx("absolute left-0 h-0.5 w-5 rounded bg-current transition-transform duration-300", open ? "top-1.5 rotate-45" : "top-0")} />
            <span className={cx("absolute left-0 top-1.5 h-0.5 w-5 rounded bg-current transition-opacity duration-200", open && "opacity-0")} />
            <span className={cx("absolute left-0 h-0.5 w-5 rounded bg-current transition-transform duration-300", open ? "top-1.5 -rotate-45" : "top-3")} />
          </span>
        </button>
      </div>

      {/* The menu panel (both states, all screen sizes). */}
      <div ref={panelRef} id="site-menu" role="region" aria-label={t.nav.panel} inert={!open || undefined}
        className={cx("absolute inset-x-0 top-full origin-top border-t border-white/10 bg-charcoal shadow-2xl transition-[opacity,transform,visibility] duration-300",
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0")}>
        <div className="safe-x mx-auto max-h-[calc(100dvh-4rem)] max-w-6xl overflow-y-auto pt-3 pb-6 sm:pt-5 sm:pb-8">
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3 lg:gap-2">
            {nav.map((n, i) => (
              <li key={n.href} style={{ transitionDelay: open ? `${60 + i * 35}ms` : "0ms" }}
                className={cx("transition-[opacity,transform] duration-300", open ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0")}>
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
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/10 pt-5 text-sm text-cream/70">
            <span>{t.lang.label}</span>
            <LanguageList linkClassName="inline-flex min-h-10 items-center rounded-full px-3 font-semibold text-cream hover:bg-white/10" activeClassName="bg-yolk text-charcoal hover:bg-yolk" />
          </div>
          {(instagram || facebook) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-cream/70">
              <span>{t.common.followUs}</span>
              {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" onClick={() => close()} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-yolk hover:text-charcoal" aria-label={t.common.instagramAria}><InstagramIcon /></a>}
              {facebook && <a href={facebook} target="_blank" rel="noopener noreferrer" onClick={() => close()} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-yolk hover:text-charcoal" aria-label={t.common.facebookAria}><FacebookIcon /></a>}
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
