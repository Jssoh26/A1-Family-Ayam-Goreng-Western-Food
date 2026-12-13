"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { cx } from "@/components/ui/styles";
import type { NavGroup } from "./nav";

export function AdminShell({ nav, user, logout, children }: {
  nav: NavGroup[]; user: { name: string; email: string; role: string }; logout: () => Promise<void>; children: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // Close the mobile drawer whenever the route changes.
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setOpen(false);
  }
  const sidebar = (
    <nav aria-label="Admin" className="flex h-full flex-col">
      <Link href="/admin/dashboard" className="flex items-center gap-2.5 px-5 py-5">
        <Image src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={36} height={36} className="rounded-full" />
        <span className="font-display text-lg font-bold text-cream">A1 Family Admin</span>
      </Link>
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {nav.map((g) => (
          <div key={g.title} className="mt-4">
            <p className="px-3 text-[0.7rem] font-semibold tracking-widest text-cream/50 uppercase">{g.title}</p>
            <ul className="mt-1 space-y-0.5">
              {g.items.map((i) => {
                // Most specific match wins, so /admin/reviews/google doesn't also highlight "Reviews".
                const active = (path === i.href || path.startsWith(i.href + "/"))
                  && !g.items.some((o) => o.href.length > i.href.length && (path === o.href || path.startsWith(o.href + "/")));
                return (
                  <li key={i.href}>
                    <Link href={i.href} aria-current={active ? "page" : undefined}
                      className={cx("block rounded-lg px-3 py-2 text-sm transition-colors", active ? "bg-yolk font-semibold text-charcoal" : "text-cream/85 hover:bg-white/10")}>
                      {i.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 p-4 text-sm text-cream/80">
        <Link href="/admin/account" className="block truncate font-semibold text-cream hover:underline">{user.name}</Link>
        <p className="truncate text-xs text-cream/60">{user.email} · {user.role}</p>
        <div className="mt-3 flex gap-3 text-xs">
          <Link href="/" target="_blank" className="hover:underline">View website ↗</Link>
          <form action={logout}><button className="hover:underline">Sign out</button></form>
        </div>
      </div>
    </nav>
  );
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[16rem_1fr]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      <aside className="hidden bg-charcoal lg:sticky lg:top-0 lg:block lg:h-dvh">{sidebar}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-charcoal px-4 py-3 lg:hidden">
        <Link href="/admin/dashboard" className="font-display font-bold text-cream">A1 Admin</Link>
        <button onClick={() => setOpen(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-cream ring-1 ring-white/30" aria-expanded={open} aria-controls="admin-drawer">Menu</button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" id="admin-drawer">
          <button className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-charcoal">{sidebar}</aside>
        </div>
      )}
      <main id="admin-main" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8"><ToastProvider>{children}</ToastProvider></main>
    </div>
  );
}
