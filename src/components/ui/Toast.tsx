"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { cx } from "./styles";

export interface ToastInput { message: string; tone?: "success" | "error" | "info"; href?: string; hrefLabel?: string }
interface ToastItem extends ToastInput { id: number }

const ToastContext = createContext<((t: ToastInput) => void) | null>(null);

/** Returns a function that shows a short status message. Safe to call outside the provider (it does nothing). */
export function useToast() {
  return useContext(ToastContext) ?? (() => {});
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const dismiss = useCallback((id: number) => {
    setItems((all) => all.filter((t) => t.id !== id));
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
  }, []);
  const show = useCallback((t: ToastInput) => {
    const id = next.current++;
    setItems((all) => [...all.slice(-3), { ...t, id }]);
    // Errors stay until dismissed so they aren't missed.
    if (t.tone !== "error") timers.current.set(id, setTimeout(() => dismiss(id), 6000));
  }, [dismiss]);
  useEffect(() => {
    const map = timers.current;
    return () => map.forEach((t) => clearTimeout(t));
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96">
        {items.map((t) => (
          <div key={t.id} className={cx("toast-in pointer-events-auto flex w-full items-start gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg ring-1",
            t.tone === "error" ? "bg-white text-danger ring-danger/30" : t.tone === "info" ? "bg-white text-ink ring-line" : "bg-charcoal text-cream ring-black/10")}>
            <span aria-hidden className="mt-0.5">{t.tone === "error" ? "⚠" : t.tone === "info" ? "ℹ" : "✓"}</span>
            <p className="flex-1">
              {t.message}
              {t.href && <> <Link href={t.href} className="font-semibold underline underline-offset-2">{t.hrefLabel ?? "Open"}</Link></>}
            </p>
            <button type="button" onClick={() => dismiss(t.id)} className="-m-1 rounded p-1 opacity-70 hover:opacity-100" aria-label="Dismiss message">✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
