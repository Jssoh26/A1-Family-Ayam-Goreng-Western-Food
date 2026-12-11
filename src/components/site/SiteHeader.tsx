"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "../ui/styles";
import { FacebookIcon, InstagramIcon } from "./Icons";

const NAV = [
  { href: "/menu", label: "Menu", note: "Fried chicken, chops & more" },
  { href: "/our-story", label: "Our Story", note: "Our history and journey" },
  { href: "/outlets", label: "Outlets", note: "Addresses, hours & directions" },
  { href: "/promotions", label: "Promotions", note: "Current offers" },
  { href: "/reviews", label: "Reviews", note: "What customers say" },
  { href: "/contact", label: "Contact", note: "Questions & feedback" },
];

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

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header ref={headerRef} data-collapsed={collapsed || undefined}
      className={cx("sticky top-0 z-40 transition-[background-color,box-shadow] duration-300",
        collapsed || open ? "bg-charcoal/95 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.55)] backdrop-blur-md" : "bg-charcoal")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-yolk focus:px-3 focus:py-2 focus:text-charcoal">Skip to content</a>
      <div className="safe-x mx-auto flex h-16 max-w-6xl items-center gap-4 sm:h-[4.5rem]">
        <Link href="/" className="group flex shrink-0 items-center gap-3 text-cream" aria-label="A1 Family Ayam Goreng & Western Food, home">
          <Image src="/brand/a1-logo-256.webp" alt="" width={44} height={44} priority
            className={cx("rounded-full ring-2 ring-yolk/70 transition-transform duration-300 group-hover:rotate-[-6deg]", collapsed && "scale-90")} />
          <span className={cx("origin-left leading-tight transition-transform duration-300", collapsed && "scale-95")}>
            <span className="block font-display text-lg font-bold tracking-tight">A1 Family</span>
            <span className="block text-[0.7rem] uppercase tracking-[0.18em] text-yolk">Ayam Goreng &amp; Western</span>
          </span>
        </Link>

        {/* Expanded state only: inline links (wide screens). Hidden and inert when collapsed, so they can't be tabbed to. */}
        <nav aria-label="Main" inert={collapsed || undefined} aria-hidden={collapsed || undefined}
          className={cx("ml-auto hidden transition-[opacity,transform] duration-300 lg:block",
            collapsed ? "pointer-events-none -translate-y-1 opacity-0" : "opacity-100")}>
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                  className={cx("rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                    isActive(n.href) ? "bg-yolk text-charcoal" : "text-cream/85 hover:bg-white/10 hover:text-cream")}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <button ref={buttonRef} type="button"
          className={cx("ml-auto inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-cream ring-1 ring-white/15 transition-colors hover:bg-white/10 lg:ml-2",
            open && "bg-yolk text-charcoal ring-yolk hover:bg-yolk")}
          aria-expanded={open} aria-controls="site-menu" aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}>
          <span className="relative block h-3.5 w-5" aria-hidden>
            <span className={cx("absolute left-0 h-0.5 w-5 rounded bg-current transition-transform duration-300", open ? "top-1.5 rotate-45" : "top-0")} />
            <span className={cx("absolute left-0 top-1.5 h-0.5 w-5 rounded bg-current transition-opacity duration-200", open && "opacity-0")} />
            <span className={cx("absolute left-0 h-0.5 w-5 rounded bg-current transition-transform duration-300", open ? "top-1.5 -rotate-45" : "top-3")} />
          </span>
          <span className="hidden sm:inline">{open ? "Close" : "Menu"}</span>
        </button>
      </div>

      {/* The menu panel (both states, all screen sizes). */}
      <div ref={panelRef} id="site-menu" role="region" aria-label="Site menu" inert={!open || undefined}
        className={cx("absolute inset-x-0 top-full origin-top border-t border-white/10 bg-charcoal shadow-2xl transition-[opacity,transform,visibility] duration-300",
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0")}>
        <div className="safe-x mx-auto max-h-[calc(100dvh-4rem)] max-w-6xl overflow-y-auto pt-3 pb-6 sm:pt-5 sm:pb-8">
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3 lg:gap-2">
            {NAV.map((n, i) => (
              <li key={n.href} style={{ transitionDelay: open ? `${60 + i * 35}ms` : "0ms" }}
                className={cx("transition-[opacity,transform] duration-300", open ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0")}>
                <Link href={n.href} onClick={() => close()} aria-current={isActive(n.href) ? "page" : undefined}
                  className={cx("group flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition-colors",
                    isActive(n.href) ? "bg-yolk text-charcoal" : "text-cream hover:bg-white/8")}>
                  <span>
                    <span className="block font-display text-xl font-bold">{n.label}</span>
                    <span className={cx("block text-sm", isActive(n.href) ? "text-charcoal/75" : "text-cream/60")}>{n.note}</span>
                  </span>
                  <span aria-hidden className="text-xl transition-transform duration-200 group-hover:translate-x-1">→</span>
                </Link>
              </li>
            ))}
          </ul>
          {(instagram || facebook) && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5 text-sm text-cream/70">
              <span>Follow us</span>
              {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" onClick={() => close()} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-yolk hover:text-charcoal" aria-label="A1 Family on Instagram (opens in a new tab)"><InstagramIcon /></a>}
              {facebook && <a href={facebook} target="_blank" rel="noopener noreferrer" onClick={() => close()} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-yolk hover:text-charcoal" aria-label="A1 Family on Facebook (opens in a new tab)"><FacebookIcon /></a>}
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
