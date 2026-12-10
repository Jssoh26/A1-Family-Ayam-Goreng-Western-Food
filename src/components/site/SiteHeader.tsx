"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cx } from "../ui/styles";

const NAV = [
  { href: "/menu", label: "Menu" },
  { href: "/our-story", label: "Our Story" },
  { href: "/outlets", label: "Outlets" },
  { href: "/promotions", label: "Promotions" },
  { href: "/reviews", label: "Reviews" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  // Close the mobile menu whenever the route changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <header className={cx("sticky top-0 z-40 transition-[background,box-shadow] duration-300", scrolled || open ? "bg-charcoal/95 shadow-lg backdrop-blur" : "bg-charcoal")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-yolk focus:px-3 focus:py-2 focus:text-charcoal">Skip to content</a>
      <div className="safe-x mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 sm:h-18">
        <Link href="/" className="flex items-center gap-3 text-cream" aria-label="A1 Family Ayam Goreng & Western Food — home">
          <Image src="/brand/a1-logo-256.webp" alt="" width={44} height={44} className="rounded-full ring-2 ring-yolk/70" priority />
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight">A1 Family</span>
            <span className="block text-[0.7rem] uppercase tracking-[0.18em] text-yolk">Ayam Goreng &amp; Western</span>
          </span>
        </Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => {
              const active = pathname === n.href || pathname.startsWith(n.href + "/");
              return (
                <li key={n.href}>
                  <Link href={n.href} aria-current={active ? "page" : undefined}
                    className={cx("rounded-full px-3.5 py-2 text-sm font-semibold transition-colors", active ? "bg-yolk text-charcoal" : "text-cream/85 hover:bg-white/10 hover:text-cream")}>
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-full text-cream hover:bg-white/10 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="relative block h-3.5 w-5" aria-hidden>
            <span className={cx("absolute left-0 h-0.5 w-5 bg-current transition", open ? "top-1.5 rotate-45" : "top-0")} />
            <span className={cx("absolute left-0 top-1.5 h-0.5 w-5 bg-current transition", open && "opacity-0")} />
            <span className={cx("absolute left-0 h-0.5 w-5 bg-current transition", open ? "top-1.5 -rotate-45" : "top-3")} />
          </span>
        </button>
      </div>
      <nav id="mobile-nav" aria-label="Mobile" className={cx("lg:hidden overflow-hidden transition-[max-height] duration-300", open ? "max-h-[80dvh]" : "max-h-0")}>
        <ul className="safe-x space-y-1 pb-5 pt-1">
          {NAV.map((n) => (
            <li key={n.href}>
              <Link href={n.href} className={cx("block rounded-xl px-4 py-3.5 text-lg font-semibold", pathname.startsWith(n.href) ? "bg-yolk text-charcoal" : "text-cream hover:bg-white/10")}>
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
