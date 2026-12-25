"use client";
import { useEffect, useRef } from "react";
import { calmMotion } from "@/lib/motion-pref";
import { across, pull, shareAfter, tilt } from "@/lib/pointer-effects";
import { subscribeScroll } from "./scroll-engine";

/**
 * Everything on the public site that answers the position of a mouse (never touch). One set of listeners and one animation loop:
 * - The cursor accent: a dot that sticks to the pointer and a ring that trails a little behind it. Decoration on top of the normal cursor: the
 *   real cursor is never hidden, both shapes ignore pointer events (so clicks, text selection and keyboard use are untouched), and nothing
 *   depends on it. The ring grows over links and buttons, more over dish cards ([data-cursor="card"]), and shrinks over text fields.
 * - Dish cards light up under the pointer (--mx / --my) and turn their face towards it (--tilt-x / --tilt-y).
 * - Main buttons ([data-magnet]) lean towards it (--pull-x / --pull-y).
 * - A dark band ([data-lamp]) is lit by a warm lamp that travels with the ring (.lamp in globals.css).
 * The numbers come from lib/pointer-effects.ts, the smoothing of cards and buttons from the stylesheet.
 *
 * Only runs with a precise hovering pointer and while motion is on (motion-pref.ts); the footer switch stops and restarts it at once. Moves
 * with transform only, and the loop stops as soon as the ring has caught up with the pointer.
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
    let frame = 0, last = 0, seen = false;
    // What is under the pointer.
    let card: HTMLElement | null = null, magnet: HTMLElement | null = null, band: HTMLElement | null = null;
    const draw = (now: number) => {
      frame = 0;
      // Read first (the boxes of what is under the pointer), then write.
      const cardBox = card?.getBoundingClientRect(), magnetBox = magnet?.getBoundingClientRect(), bandBox = band?.getBoundingClientRect();
      const ms = last ? Math.min(now - last, 50) : 1000 / 60; // the same pace on 60 and 144 Hz screens
      last = now;
      const close = shareAfter(0.6, ms), trail = shareAfter(0.16, ms), grow = shareAfter(0.2, ms);
      dx += (tx - dx) * close; dy += (ty - dy) * close;
      rx += (tx - rx) * trail; ry += (ty - ry) * trail; scale += (tscale - scale) * grow;
      dotEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      ringEl.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      if (card && cardBox) {
        const turn = tilt(across(tx, cardBox.left, cardBox.width), across(ty, cardBox.top, cardBox.height));
        card.style.setProperty("--mx", `${(tx - cardBox.left).toFixed(0)}px`); card.style.setProperty("--my", `${(ty - cardBox.top).toFixed(0)}px`);
        card.style.setProperty("--tilt-x", `${turn.x.toFixed(2)}deg`); card.style.setProperty("--tilt-y", `${turn.y.toFixed(2)}deg`);
      }
      if (magnet && magnetBox) {
        const lean = pull(across(tx, magnetBox.left, magnetBox.width), across(ty, magnetBox.top, magnetBox.height));
        magnet.style.setProperty("--pull-x", `${lean.x.toFixed(1)}px`); magnet.style.setProperty("--pull-y", `${lean.y.toFixed(1)}px`);
      }
      const lamp = band?.querySelector<HTMLElement>(".lamp-light");
      if (lamp && bandBox) lamp.style.transform = `translate3d(${(rx - bandBox.left).toFixed(1)}px, ${(ry - bandBox.top).toFixed(1)}px, 0)`;
      if (Math.abs(tx - rx) > 0.3 || Math.abs(ty - ry) > 0.3 || Math.abs(tx - dx) > 0.3 || Math.abs(ty - dy) > 0.3 || Math.abs(tscale - scale) > 0.01) frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const enterBand = (next: HTMLElement | null) => {
      if (next === band) return;
      if (band) delete band.dataset.lit;
      if (next) next.dataset.lit = "";
      band = next;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX; ty = e.clientY;
      if (!seen) { seen = true; dx = rx = tx; dy = ry = ty; ringEl.style.opacity = "1"; dotEl.style.opacity = "1"; }
      const t = e.target as Element | null;
      card = t?.closest?.<HTMLElement>('[data-cursor="card"]') ?? null;
      magnet = t?.closest?.<HTMLElement>("[data-magnet]") ?? null;
      enterBand(t?.closest?.<HTMLElement>("[data-lamp]") ?? null);
      const link = t?.closest?.("a[href], button, summary, [role='button'], label, select");
      const text = t?.closest?.("input, textarea");
      tscale = text ? 0.5 : card ? 2.6 : link ? 1.7 : 1;
      ringEl.dataset.state = text ? "text" : card ? "card" : link ? "link" : "idle";
      dotEl.style.opacity = text ? "0" : "1"; // the text cursor stays the only marker inside a text field
      kick();
    };
    const onLeave = () => { ringEl.style.opacity = "0"; dotEl.style.opacity = "0"; seen = false; enterBand(null); };
    const onDown = () => { tscale *= 0.8; kick(); };
    let running = false;
    let unscroll: (() => void) | null = null;
    const stop = () => {
      if (!running) return;
      running = false;
      document.removeEventListener("pointermove", onMove); document.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      unscroll?.();
      unscroll = null;
      if (frame) cancelAnimationFrame(frame);
      frame = last = 0;
      onLeave();
    };
    const sync = () => {
      if (calmMotion.matches) return stop();
      if (running) return;
      running = true;
      document.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerdown", onDown, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      unscroll = subscribeScroll(() => { if (band) kick(); }); // the lamp stays under a resting pointer while the band scrolls past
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
