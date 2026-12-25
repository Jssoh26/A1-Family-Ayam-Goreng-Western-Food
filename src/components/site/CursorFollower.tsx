"use client";
import { useEffect, useRef } from "react";
import { calmMotion } from "@/lib/motion-pref";

/**
 * A small cursor accent for desktop visitors only: a dot that sticks to the pointer and a ring that trails a little behind it.
 * It is decoration on top of the normal cursor: the real cursor is never hidden, both shapes ignore pointer events (so clicks,
 * text selection and keyboard use are untouched), and nothing depends on it.
 * - Only runs with a precise hovering pointer (not touch) and while motion is on (motion-pref.ts); the footer switch stops and restarts it at once.
 * - The ring grows over links and buttons, more over dish cards ([data-cursor="card"]), and shrinks over text fields.
 * - Over a dish card it also tells the card where the pointer is (--mx / --my) so the card can light up under it.
 * - Moves with transform only; the animation loop stops as soon as the ring has caught up with the pointer.
 */
export function CursorFollower() {
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ringEl = ring.current, dotEl = dot.current;
    if (!ringEl || !dotEl) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    let tx = -100, ty = -100; // where the pointer is
    let dx = -100, dy = -100; // the dot (sticks close)
    let rx = -100, ry = -100, scale = 1, tscale = 1; // the ring (trails)
    let frame = 0, seen = false;
    let card: HTMLElement | null = null;
    const draw = () => {
      frame = 0;
      // Read first (the card's box), then write.
      const box = card?.getBoundingClientRect();
      dx += (tx - dx) * 0.6; dy += (ty - dy) * 0.6;
      rx += (tx - rx) * 0.16; ry += (ty - ry) * 0.16; scale += (tscale - scale) * 0.2;
      dotEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      ringEl.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      if (card && box) { card.style.setProperty("--mx", `${(tx - box.left).toFixed(0)}px`); card.style.setProperty("--my", `${(ty - box.top).toFixed(0)}px`); }
      if (Math.abs(tx - rx) > 0.3 || Math.abs(ty - ry) > 0.3 || Math.abs(tx - dx) > 0.3 || Math.abs(ty - dy) > 0.3 || Math.abs(tscale - scale) > 0.01) frame = requestAnimationFrame(draw);
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX; ty = e.clientY;
      if (!seen) { seen = true; dx = rx = tx; dy = ry = ty; ringEl.style.opacity = "1"; dotEl.style.opacity = "1"; }
      const t = e.target as Element | null;
      card = (t?.closest?.('[data-cursor="card"]') as HTMLElement | null) ?? null;
      const link = t?.closest?.("a[href], button, summary, [role='button'], label, select");
      const text = t?.closest?.("input, textarea");
      tscale = text ? 0.5 : card ? 2.6 : link ? 1.7 : 1;
      ringEl.dataset.state = text ? "text" : card ? "card" : link ? "link" : "idle";
      dotEl.style.opacity = text ? "0" : "1"; // the text cursor stays the only marker inside a text field
      kick();
    };
    const onLeave = () => { ringEl.style.opacity = "0"; dotEl.style.opacity = "0"; seen = false; };
    const onDown = () => { tscale *= 0.8; kick(); };
    let running = false;
    const stop = () => {
      if (!running) return;
      running = false;
      document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      onLeave();
    };
    const sync = () => {
      if (calmMotion.matches) return stop();
      if (running) return;
      running = true;
      document.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerdown", onDown, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    };
    calmMotion.addEventListener("change", sync);
    sync();
    return () => {
      calmMotion.removeEventListener("change", sync);
      stop();
    };
  }, []);
  return (
    <>
      <div ref={ring} aria-hidden data-state="idle" className="cursor-ring" />
      <div ref={dot} aria-hidden className="cursor-dot" />
    </>
  );
}
