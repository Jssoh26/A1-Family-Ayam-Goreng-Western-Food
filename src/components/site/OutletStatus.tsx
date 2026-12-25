"use client";
import { useEffect, useState } from "react";
import { outletStatus, type HourException, type OutletState, type PublicHoliday } from "@/lib/hours";
import type { OpeningHours } from "@/lib/public-data";
import { cx } from "../ui/styles";

export type StatusLabels = Record<OutletState, string>;
export interface StatusInput { openingHours: OpeningHours[]; exceptions: HourException[]; temporarilyClosed: boolean }

/** Green when open, grey otherwise; the text always says which, so colour is never the only cue. The pins' green is a touch deeper than `leaf`: white numbers sit on it. */
export const STATE_STYLE: Record<OutletState, { pill: string; dot: string; pin: string }> = {
  open: { pill: "bg-leaf/15 text-leaf-deep", dot: "bg-leaf", pin: "#2b8436" },
  closed: { pill: "bg-charcoal/10 text-ink", dot: "bg-muted", pin: "#7b746c" },
  temporarily_closed: { pill: "bg-chili/12 text-chili-deep", dot: "bg-chili", pin: "#7b746c" },
  hours_may_differ: { pill: "bg-yolk/30 text-ink", dot: "bg-yolk-deep", pin: "#7b746c" },
  unknown: { pill: "bg-charcoal/10 text-muted", dot: "bg-muted", pin: "#7b746c" },
};

/**
 * Recomputes the status in the visitor's browser every minute (Singapore time), so a page
 * left open still flips at opening and closing time. `initial` is the server's answer,
 * used for the first render.
 */
export function useOutletStatus(o: StatusInput, holidays: PublicHoliday[], initial: OutletState): OutletState {
  const [state, setState] = useState(initial);
  useEffect(() => {
    const tick = () => setState(outletStatus(o, holidays));
    const id = setInterval(tick, 60_000);
    const first = setTimeout(tick, 0);
    return () => { clearInterval(id); clearTimeout(first); };
  }, [o, holidays]);
  return state;
}

export function OutletStatusBadge({ outlet, holidays, initial, labels, className }: {
  outlet: StatusInput; holidays: PublicHoliday[]; initial: OutletState; labels: StatusLabels; className?: string;
}) {
  const state = useOutletStatus(outlet, holidays, initial);
  if (state === "unknown") return null;
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", STATE_STYLE[state].pill, className)} role="status">
      <span aria-hidden className={cx("size-2 rounded-full", STATE_STYLE[state].dot)} />
      {labels[state]}
    </span>
  );
}

/** Ask the outlet map on this page to show an outlet (pans to its pin and opens its details). */
export function ShowOnMapButton({ id, label, className }: { id: string; label: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new CustomEvent("a1:outlet-focus", { detail: id }))}>
      <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" /><circle cx="10" cy="8" r="2.2" /></svg>
      {label}
    </button>
  );
}

/** Highlights its card while that outlet is selected on the map. */
export function OutletSelectable({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setActive((e as CustomEvent<string | null>).detail === id);
    window.addEventListener("a1:outlet-selected", on);
    return () => window.removeEventListener("a1:outlet-selected", on);
  }, [id]);
  return (
    <div data-active={active || undefined}
      className={cx("h-full rounded-[var(--radius-card)] transition-shadow duration-300", active && "shadow-[0_0_0_3px_var(--color-yolk)]", className)}>
      {children}
    </div>
  );
}
