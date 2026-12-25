"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { calmMotion, subscribeMotion } from "@/lib/motion-pref";
import { canDraw3D } from "@/lib/webgl";
import type { BurgerSceneProps } from "./burger3d/BurgerScene";

/** Set when the 3D burger had to stop (too slow, or its graphics context was lost): the drawing stays until the site is opened again. */
let gaveUp = false;

const pageLoaded = () => new Promise<void>((done) => {
  if (document.readyState === "complete") done();
  else window.addEventListener("load", () => done(), { once: true });
});
const quietMoment = () => new Promise<void>((done) => {
  if ("requestIdleCallback" in window) window.requestIdleCallback(() => done(), { timeout: 2000 });
  else setTimeout(done, 300);
});
/** The drawing has finished putting itself together (`kb-drop` in globals.css). */
const built = (el: HTMLElement) =>
  Promise.allSettled(el.getAnimations({ subtree: true }).filter((a) => (a as CSSAnimation).animationName === "kb-drop").map((a) => a.finished));

/**
 * The hero's burger. The drawing (passed in as `children`) is in the page from the first paint and is all that many visitors ever need.
 * When motion is on and the device can do it, the same burger takes over in 3D. Nothing of it is downloaded until the page has loaded and
 * the drawing, on screen, has finished putting itself together (so the download can never make it stutter), and the drawing leaves only
 * once the first 3D frame is in its place.
 */
export function HeroBurger({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<{ Scene: ComponentType<BurgerSceneProps>; shapes: BurgerSceneProps["shapes"] } | null>(null);
  const [shown, setShown] = useState(false);
  const calm = useSyncExternalStore(subscribeMotion, () => calmMotion.matches, () => true);

  const onShown = useCallback(() => setShown(true), []);
  const backToTheDrawing = useCallback(() => { setShown(false); setScene(null); }, []);
  const onGiveUp = useCallback((reason: string) => {
    gaveUp = true;
    console.info(`[hero] 3D burger switched off: ${reason}. The drawing takes its place.`);
    backToTheDrawing();
  }, [backToTheDrawing]);

  useEffect(() => {
    const el = box.current;
    if (!el || calm || gaveUp) return;
    let wanted = true;
    const start = async () => {
      await pageLoaded();
      await built(el);
      await quietMoment();
      if (!wanted || !canDraw3D()) return;
      const { default: Scene, prepare } = await import("./burger3d/BurgerScene");
      const shapes = await prepare();
      if (wanted) setScene({ Scene, shapes });
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      start().catch((err: unknown) => console.info("[hero] the 3D burger could not be loaded; the drawing stays.", err));
    });
    io.observe(el);
    return () => { wanted = false; io.disconnect(); backToTheDrawing(); };
  }, [calm, backToTheDrawing]);

  return (
    <div ref={box} className="kb-box" data-3d={shown ? "" : undefined}>
      {children}
      {scene && <scene.Scene shapes={scene.shapes} onShown={onShown} onGiveUp={onGiveUp} />}
    </div>
  );
}
