"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { cx } from "@/components/ui/styles";
import { ChevronIcon, NavGlyph, SidebarToggleIcon, SignOutIcon } from "./AdminIcons";
import { NAV_PIN_COOKIE, activeHref, type NavGroup } from "./nav";

/** Remember only "the sidebar is pinned open" (no identifier) so the server can render the right width without a flash. */
function rememberPinned(pinned: boolean) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${NAV_PIN_COOKIE}=${pinned ? "pinned" : ""}; Path=/admin; Max-Age=${pinned ? 31536000 : 0}; SameSite=Lax${secure}`;
}

/** True when this focus came from the keyboard (Tab), not from a click or a tap. */
function keyboardFocus(el: EventTarget | null) {
  try { return el instanceof Element && el.matches(":focus-visible"); } catch { return true; }
}

/**
 * Admin navigation: grouped, collapsible sections.
 * - Large screens: the sidebar is either kept open (it makes room for itself and the page narrows) or
 *   collapsed to a narrow icon rail (the page widens). The button at the top switches between the two,
 *   and the choice is remembered. A collapsed rail opens over the page, without moving it, while a mouse
 *   rests on it or the keyboard is in it, and on touch screens (no hover) when a section icon is tapped.
 * - Smaller screens: the same list in a drawer.
 * Hiding a link is only a convenience; every page and action still checks permission on the server.
 */
function NavTree({ nav, path, expanded, user, logout, pinned = false, onToggle, onPeek, onNavigate }: {
  nav: NavGroup[]; path: string; expanded: boolean; user: { name: string; email: string; role: string }; logout: () => Promise<void>;
  pinned?: boolean; onToggle?: () => void; onPeek?: () => void; onNavigate?: () => void;
}) {
  const current = activeHref(nav, path);
  const activeGroup = nav.find((g) => g.items.some((i) => i.href === current))?.title;
  const [open, setOpen] = useState<Set<string>>(() => new Set(activeGroup ? [activeGroup] : []));
  // Open the section of the page you move to.
  const [lastGroup, setLastGroup] = useState(activeGroup);
  if (lastGroup !== activeGroup) {
    setLastGroup(activeGroup);
    if (activeGroup) setOpen((o) => new Set(o).add(activeGroup));
  }
  const baseId = useId();
  const toggle = (t: string) => setOpen((o) => { const n = new Set(o); if (n.has(t)) n.delete(t); else n.add(t); return n; });
  // A section icon pressed while the rail is collapsed (a tap on a touch screen, where nothing hovers):
  // open the rail over the page with that section open, instead of toggling a section nobody can see.
  const pressGroup = (t: string) => {
    if (!expanded && onPeek) { onPeek(); setOpen((o) => new Set(o).add(t)); return; }
    toggle(t);
  };
  const toggleLabel = pinned ? "Collapse sidebar" : "Keep sidebar open";

  return (
    <nav aria-label="Admin" className="flex h-full flex-col">
      <Link href="/admin/dashboard" onClick={onNavigate} aria-label="A1 Family Admin: dashboard" className="flex h-16 shrink-0 items-center gap-3 px-[1.05rem]">
        <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={36} height={36} className="size-9 shrink-0 rounded-full" />
        <span className={cx("whitespace-nowrap font-display text-lg font-bold text-cream transition-opacity duration-150", expanded ? "opacity-100 delay-75" : "opacity-0")}>A1 Family Admin</span>
      </Link>

      {/* Collapse / keep open. Its icon stays in the icon column, so opening the rail never moves it from under the pointer. */}
      {onToggle && (
        <div className="shrink-0 px-3 pb-2">
          <button type="button" onClick={onToggle} aria-controls="admin-sidebar" aria-expanded={pinned} aria-label={toggleLabel} title={toggleLabel}
            className="flex h-10 w-full items-center gap-3 rounded-xl px-[0.7rem] text-left text-sm font-semibold text-cream/70 transition-colors hover:bg-white/10 hover:text-cream">
            <span className="grid size-7 shrink-0 place-items-center"><SidebarToggleIcon open={pinned} /></span>
            <span className={cx("whitespace-nowrap transition-opacity duration-150", expanded ? "opacity-100 delay-75" : "opacity-0")}>{toggleLabel}</span>
          </button>
        </div>
      )}

      {/* One scroll area, and only if the open sections don't fit. */}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 [scrollbar-color:rgb(255_255_255/0.22)_transparent] [scrollbar-width:thin]">
        <ul className="space-y-1">
          {nav.map((g) => {
            const isOpen = expanded && open.has(g.title);
            const hasActive = g.title === activeGroup;
            const panelId = `${baseId}-${g.title.replace(/\W+/g, "-")}`;
            return (
              <li key={g.title}>
                <button type="button" onClick={() => pressGroup(g.title)} aria-expanded={isOpen} aria-controls={panelId} aria-label={g.title} title={expanded ? undefined : g.title}
                  className={cx("flex h-11 w-full items-center gap-3 rounded-xl px-[0.7rem] text-left text-sm font-semibold transition-colors",
                    hasActive ? "bg-white/10 text-yolk" : "text-cream/85 hover:bg-white/10 hover:text-cream")}>
                  <span className={cx("grid size-7 shrink-0 place-items-center rounded-lg transition-colors", hasActive && !expanded && "bg-yolk text-charcoal")}><NavGlyph name={g.icon} /></span>
                  <span className={cx("flex-1 whitespace-nowrap transition-opacity duration-150", expanded ? "opacity-100 delay-75" : "opacity-0")}>{g.title}</span>
                  <ChevronIcon className={cx("size-4 shrink-0 transition-[rotate,opacity] duration-200", expanded ? "opacity-70" : "opacity-0", isOpen && "rotate-180")} />
                </button>
                <div id={panelId} className={cx("grid transition-[grid-template-rows] duration-200 ease-out", isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                  <ul className="min-h-0 overflow-hidden" inert={!isOpen || undefined}>
                    {g.items.map((i) => {
                      const active = i.href === current;
                      return (
                        <li key={i.href}>
                          <Link href={i.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                            className={cx("ml-[1.45rem] flex min-h-9 items-center whitespace-nowrap rounded-lg border-l border-white/10 py-1.5 pr-3 pl-5 text-sm transition-colors",
                              active ? "border-yolk bg-yolk font-semibold text-charcoal" : "text-cream/80 hover:bg-white/10 hover:text-cream")}>
                            {i.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="shrink-0 border-t border-white/10 p-3 text-sm text-cream/80">
        <div className="flex items-center gap-3 px-[0.35rem]">
          <Link href="/admin/account" onClick={onNavigate} aria-label={`Your account: ${user.name}`} title={expanded ? undefined : user.name}
            className="grid size-8 shrink-0 place-items-center rounded-full bg-yolk text-sm font-bold text-charcoal">{user.name.trim().charAt(0).toUpperCase() || "?"}</Link>
          <div className={cx("min-w-0 flex-1 transition-opacity duration-150", expanded ? "opacity-100 delay-75" : "pointer-events-none opacity-0")} aria-hidden={!expanded || undefined}>
            <Link href="/admin/account" onClick={onNavigate} tabIndex={expanded ? 0 : -1} className="block truncate font-semibold text-cream hover:underline">{user.name}</Link>
            <p className="truncate text-xs text-cream/60">{user.role}</p>
          </div>
        </div>
        {/* One sign-out button that never moves: the rail opening on hover must not shift what the pointer is aimed at. */}
        <div className="mt-3 flex items-center gap-3 px-[0.35rem] text-xs">
          <form action={logout} className="shrink-0">
            <button aria-label="Sign out" title={expanded ? undefined : "Sign out"} className="flex h-8 items-center gap-2 rounded-lg text-cream/70 hover:bg-white/10 hover:text-cream">
              <span className="grid size-8 place-items-center"><SignOutIcon /></span>
              {expanded && <span className="pr-2 font-semibold">Sign out</span>}
            </button>
          </form>
          <Link href="/" target="_blank" tabIndex={expanded ? 0 : -1} aria-hidden={!expanded || undefined}
            className={cx("whitespace-nowrap transition-opacity duration-150 hover:underline", expanded ? "opacity-100 delay-75" : "pointer-events-none opacity-0")}>View website ↗</Link>
        </div>
      </div>
    </nav>
  );
}

export function AdminShell({ nav, user, logout, initialPinned = false, children }: {
  nav: NavGroup[]; user: { name: string; email: string; role: string }; logout: () => Promise<void>; initialPinned?: boolean; children: React.ReactNode;
}) {
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [pinned, setPinned] = useState(initialPinned);
  const [hover, setHover] = useState(false); // a mouse rests on the collapsed rail
  const [focused, setFocused] = useState(false); // the keyboard is in the rail
  const [peek, setPeek] = useState(false); // a section icon was pressed on the collapsed rail (touch screens)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // After "Collapse sidebar" is pressed with the mouse still on the rail, hovering must not hold it open
  // until the mouse has left once (otherwise the press would look as if it did nothing).
  const hoverBlocked = useRef(false);
  const mouseInside = useRef(false);
  const railRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  // Close the drawer, and a rail opened by a tap, whenever the route changes.
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setDrawer(false);
    setPeek(false);
  }
  useEffect(() => () => { if (hoverTimer.current) clearTimeout(hoverTimer.current); }, []);
  // A rail opened by a tap closes again on a tap elsewhere, or Escape. (Layout effect: listening from the very
  // moment the rail is shown, so even an immediate tap elsewhere closes it.)
  useLayoutEffect(() => {
    if (!peek) return;
    const away = (e: PointerEvent) => { if (!railRef.current?.contains(e.target as Node)) setPeek(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPeek(false); };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", onKey); };
  }, [peek]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", onKey);
    drawerRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  const expanded = pinned || hover || focused || peek;
  const togglePinned = () => {
    const next = !pinned;
    setPinned(next);
    rememberPinned(next);
    setPeek(false);
    if (!next) {
      if (mouseInside.current) hoverBlocked.current = true;
      if (hoverTimer.current) clearTimeout(hoverTimer.current); // also a hover that is about to open it
      setHover(false);
      setFocused(false);
    }
  };

  const mouseArrived = () => {
    mouseInside.current = true;
    if (hoverBlocked.current) return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHover(true), 90);
  };

  return (
    <div className="min-h-dvh">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>

      {/* Large screens: the rail. The wrapper keeps its width; the panel inside grows over the page. */}
      <aside aria-label="Sidebar" className="hidden lg:block"
        // Mouse only: touch screens have no hover. A short delay on the way in stops a mouse that merely crosses the rail
        // from flashing it open; a short one on the way out stops flicker between items.
        onPointerEnter={(e) => { if (e.pointerType === "mouse") mouseArrived(); }}
        // The page can load with the mouse already resting on the rail (a refresh), and then no "enter" ever comes:
        // the first move counts as one.
        onPointerMove={(e) => { if (e.pointerType === "mouse" && !mouseInside.current) mouseArrived(); }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          mouseInside.current = false;
          hoverBlocked.current = false;
          if (hoverTimer.current) clearTimeout(hoverTimer.current);
          hoverTimer.current = setTimeout(() => { setHover(false); setPeek(false); }, 160);
        }}
        // Only keyboard focus opens the rail: a clicked link keeps focus after the page changes, and must not hold it open.
        onFocus={(e) => { if (keyboardFocus(e.target)) setFocused(true); }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false); }}>
        <div id="admin-sidebar" ref={railRef} data-state={pinned ? "open" : expanded ? "peek" : "collapsed"}
          className={cx("fixed inset-y-0 left-0 z-40 overflow-hidden bg-charcoal transition-[width,box-shadow] duration-200 ease-out",
            expanded ? "w-64" : "w-[4.5rem]", expanded && !pinned && "shadow-[8px_0_30px_-8px_rgb(0_0_0/0.5)]")}>
          <div className="h-full w-64"><NavTree nav={nav} path={path} expanded={expanded} user={user} logout={logout} pinned={pinned} onToggle={togglePinned} onPeek={() => setPeek(true)} onNavigate={() => setPeek(false)} /></div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-charcoal px-4 py-3 lg:hidden">
        <Link href="/admin/dashboard" className="font-display font-bold text-cream">A1 Admin</Link>
        <button onClick={() => setDrawer(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-cream ring-1 ring-white/30" aria-expanded={drawer} aria-controls="admin-drawer">Menu</button>
      </header>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu" id="admin-drawer" ref={drawerRef}>
          <button className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-charcoal"><NavTree nav={nav} path={path} expanded user={user} logout={logout} onNavigate={() => setDrawer(false)} /></aside>
        </div>
      )}

      <main id="admin-main" className={cx("min-w-0 px-4 py-6 transition-[padding] duration-200 ease-out sm:px-6 lg:py-8", pinned ? "lg:pl-[18rem] lg:pr-10" : "lg:pl-[6.5rem] lg:pr-10")}>
        <ToastProvider>{children}</ToastProvider>
      </main>
    </div>
  );
}
