"use client";
import { useEffect, useRef } from "react";

/**
 * A small ring that trails the mouse, for desktop visitors only. It is decoration on top of the
 * normal cursor: the real cursor is never hidden, the ring ignores pointer events (so clicks,
 * text selection and keyboard use are untouched), and nothing depends on it.
 * - Only runs with a precise hovering pointer (not touch) and without prefers-reduced-motion.
 * - Grows over links and buttons, and more over dish cards ([data-cursor="card"]).
 * - Moves with transform only; the animation loop stops as soon as the ring has caught up.
 */
export function CursorFollower() {
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ring.current;
    if (!el) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || reduce.matches) return;
    let x = -100, y = -100, tx = -100, ty = -100, scale = 1, tscale = 1, frame = 0, seen = false;
    const draw = () => {
      frame = 0;
      x += (tx - x) * 0.22; y += (ty - y) * 0.22; scale += (tscale - scale) * 0.2;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3 || Math.abs(tscale - scale) > 0.01) frame = requestAnimationFrame(draw);
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX; ty = e.clientY;
      if (!seen) { seen = true; x = tx; y = ty; el.style.opacity = "1"; }
      const t = e.target as Element | null;
      const card = t?.closest?.('[data-cursor="card"]');
      const link = t?.closest?.("a[href], button, summary, [role='button'], label, select");
      const text = t?.closest?.("input, textarea");
      tscale = text ? 0.5 : card ? 2.6 : link ? 1.7 : 1;
      el.dataset.state = text ? "text" : card ? "card" : link ? "link" : "idle";
      kick();
    };
    const onLeave = () => { el.style.opacity = "0"; seen = false; };
    const onDown = () => { tscale *= 0.8; kick(); };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <div ref={ring} aria-hidden data-state="idle" className="cursor-ring" />;
}
