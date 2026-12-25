"use client";
import { useEffect, useRef, useState } from "react";
import { addAfterEffect, createRoot, extend, useFrame, useThree } from "@react-three/fiber";
import { Group, Mesh, setConsoleFunction } from "three";
import { gsap, useGSAP } from "@/lib/gsap";
import { clamp } from "@/lib/motion";
import { subscribeScroll } from "../scroll-engine";
import { Burger, buildShapes, type Shapes } from "./Burger";
import { OPEN_BY, VIEW } from "./geometry";

/**
 * The hero's burger as a real object: it opens up and turns once to say hello, looks towards the pointer, comes apart as the page is
 * scrolled, and makes a quarter turn each time it hops (the hop itself is the stylesheet's `kb-bounce`, on a box around the canvas).
 *
 * HeroBurger.tsx loads this file after the page is usable, and keeps the drawing underneath until the first frame here is on screen.
 *  - The graphics chip prepares its programs in the background first, so the page never stands still waiting for them.
 *  - It starts in exactly the pose of the drawing, so the hand-over cannot be seen; then the drawing "comes alive".
 *  - It draws only when something has moved (`frameloop: "demand"`) and it can be seen. A burger at rest or off the screen costs nothing.
 *  - If the device turns out to be too slow, or the browser takes the graphics context away, it says so and the drawing comes back.
 */
export interface BurgerSceneProps {
  /** From `prepare()`, made before the scene is mounted. */
  shapes: Shapes;
  /** The first frame is on screen. */
  onShown: () => void;
  /** It cannot go on; the reason is for the developer console. */
  onGiveUp: (reason: string) => void;
}

const FOV = (2 * Math.atan(VIEW.height / 2 / VIEW.distance) * 180) / Math.PI;

const TAU = Math.PI * 2;
/** At rest we look down on it a little, enough to see that the top is round. */
const REST_TILT = 0.24;
/** The hop comes 78 % into the 5.2 s bounce (globals.css, `kb-bounce`). */
const HOP_AFTER_MS = 4000;
/** Half of the greeting's frames took longer than this (11 a second): a slide show, and the drawing is the better picture. */
const TOO_SLOW_MS = 90;

/**
 * What three.js would say in every visitor's console although nothing is wrong: @react-three/fiber still makes a THREE.Clock, which it wants
 * to rename and nothing here uses, and some browsers cannot tell when a graphics program is ready. Everything else it says is passed on.
 */
const NOT_FOR_VISITORS = ["THREE.Clock: This module has been deprecated", "THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported"];

extend({ Group, Mesh }); // only what the scene uses, so the rest of three.js can be left out of the download

/** Every number that moves. `tilt`/`turn`/`open` belong to the greeting and the hop, `yaw`/`nod`/`lean` to the pointer, `scroll` to the page. */
const newPose = () => ({ tilt: 0, turn: 0, open: 0, yaw: 0, nod: 0, lean: 0, scroll: 0 });

function Moving({ box, shapes, onShown, onGiveUp }: BurgerSceneProps & { box: HTMLElement }) {
  const invalidate = useThree((s) => s.invalidate);
  const three = useThree((s) => s.get);
  const [ready, setReady] = useState(false);
  const [pose] = useState(newPose);
  const tilted = useRef<Group>(null);
  const turned = useRef<Group>(null);
  const layers = useRef<(Group | null)[]>([]);
  const frameTimes = useRef<number[] | null>([]); // while the greeting plays

  useFrame(() => {
    frameTimes.current?.push(performance.now());
    tilted.current?.rotation.set(pose.tilt + pose.nod, 0, pose.lean);
    if (turned.current) turned.current.rotation.y = pose.turn + pose.yaw + pose.scroll * 0.7;
    const open = Math.max(pose.open, pose.scroll);
    layers.current.forEach((layer, i) => { if (layer) layer.position.y = OPEN_BY[i] * open; });
  });

  // Left to the first frame, three.js asks for every program and the whole page waits for the answer, on some phones for a good part of a
  // second. So it asks early, looks in now and then until all of them are done, and only then starts to draw.
  useEffect(() => {
    let wanted = true;
    const { gl, scene, camera, setFrameloop } = three();
    void gl.compileAsync(scene, camera).then(() => {
      if (!wanted) return;
      setFrameloop("demand");
      setReady(true);
    });
    return () => { wanted = false; };
  }, [three]);

  useGSAP((_context, contextSafe) => {
    if (!ready) return;
    const stage = box.closest<HTMLElement>("#hero") ?? box;
    const cleanUp: (() => void)[] = [];
    // Off the screen the numbers go on moving, but nothing is drawn; when it comes back it is drawn as it stands by then.
    let inView = true;
    const watch = new IntersectionObserver((entries) => {
      inView = entries.at(-1)!.isIntersecting;
      if (inView) invalidate();
    });
    watch.observe(box);
    cleanUp.push(() => watch.disconnect());
    const onUpdate = () => { if (inView) invalidate(); };
    const listen = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener, { passive: true });
      cleanUp.push(() => el.removeEventListener(type, fn as EventListener));
    };

    // Show it once the first frame has really been drawn.
    const stopWaiting = addAfterEffect(() => { stopWaiting(); onShown(); });
    cleanUp.push(stopWaiting);
    invalidate();

    // 1. The greeting.
    gsap.timeline({ delay: 0.3, onUpdate, onComplete: () => {
      const times = frameTimes.current ?? [];
      frameTimes.current = null;
      const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
      if (gaps.length > 4 && gaps[gaps.length >> 1] > TOO_SLOW_MS) onGiveUp("drawing it takes this device too long");
    } })
      .to(pose, { tilt: REST_TILT, duration: 1, ease: "power2.inOut" }, 0)
      .to(pose, { turn: TAU, duration: 1.9, ease: "power3.inOut" }, 0)
      .to(pose, { open: 0.7, duration: 0.8, ease: "power3.out" }, 0.15)
      .to(pose, { open: 0, duration: 0.7, ease: "power2.inOut" }, 1.15);

    // 2. A quarter turn with every hop. The bounce stops by itself while the hero is off screen, and so do these.
    let hop = 0;
    const quarterTurn = contextSafe!(() => {
      if (!inView) return; // the page was scrolled on while it was about to hop
      gsap.to(pose, { turn: `+=${TAU / 4}`, duration: 1, ease: "power2.inOut", onUpdate });
    });
    listen(box.closest<HTMLElement>(".kb-whole") ?? box, "animationiteration", (e) => {
      if (e.animationName === "kb-bounce") hop = window.setTimeout(quarterTurn, HOP_AFTER_MS);
    });
    cleanUp.push(() => window.clearTimeout(hop));

    // 3. It looks towards the pointer. Not for fingers: there is nothing to follow between taps.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const follow = { duration: 0.9, ease: "power3", onUpdate };
      const yaw = gsap.quickTo(pose, "yaw", follow);
      const nod = gsap.quickTo(pose, "nod", follow);
      const lean = gsap.quickTo(pose, "lean", follow);
      let looking = false;
      const lookAway = () => {
        if (!looking) return;
        looking = false;
        yaw(0); nod(0); lean(0);
      };
      listen(window, "pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const area = stage.getBoundingClientRect();
        if (e.clientY > area.bottom || e.clientY < area.top) return lookAway();
        looking = true;
        const me = box.getBoundingClientRect();
        const x = clamp((e.clientX - me.left - me.width / 2) / (window.innerWidth / 2), -1, 1);
        const y = clamp((e.clientY - me.top - me.height / 2) / (window.innerHeight / 2), -1, 1);
        yaw(x * 0.65); nod(y * 0.2); lean(x * -0.05);
      });
      listen(document.documentElement, "pointerleave", lookAway);
    }

    // 4. It comes apart as the page is scrolled, fully by the time it reaches the top of the screen, and closes again on the way back.
    const comeApart = gsap.quickTo(pose, "scroll", { duration: 0.6, ease: "power3", onUpdate });
    let target = 0;
    cleanUp.push(subscribeScroll(() => {
      const at = box.getBoundingClientRect();
      if (at.bottom < 0 && target === 1) return;
      const next = clamp(window.scrollY / Math.max(140, (at.top + window.scrollY) * 0.8), 0, 1);
      if (next === target) return;
      target = next;
      return () => { comeApart(next); };
    }));

    return () => { for (const undo of cleanUp) undo(); };
  }, { dependencies: [ready] });

  return (
    <group ref={tilted}>
      <group ref={turned}>
        <Burger shapes={shapes} layers={(i) => (layer) => { layers.current[i] = layer; }} />
      </group>
    </group>
  );
}

export const prepare = buildShapes;

export default function BurgerScene(props: BurgerSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const [first] = useState(props); // nothing here changes while it is mounted (HeroBurger.tsx): the scene is set up once

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    setConsoleFunction((type: "log" | "warn" | "error", message: string, ...rest: unknown[]) => {
      if (!NOT_FOR_VISITORS.some((start) => message.startsWith(start))) console[type](message, ...rest);
    });

    const canvas = document.createElement("canvas"); // a fresh one each time: a canvas cannot be given a second context
    const lost = (e: Event) => { e.preventDefault(); first.onGiveUp("the browser took its graphics context away"); };
    canvas.addEventListener("webglcontextlost", lost);
    box.append(canvas);

    const root = createRoot(canvas);
    const measure = () => ({ width: box.clientWidth, height: box.clientHeight, top: 0, left: 0 });
    let resize: ResizeObserver | null = null;
    root.configure({
      frameloop: "never", // until its programs are ready, then "demand" (see `Moving`)
      flat: true, // no film-like tone mapping: the colours are the drawing's
      dpr: [1, 2],
      size: measure(),
      camera: { position: [0, 0, VIEW.distance], fov: FOV, near: 5, far: 14 },
      gl: { alpha: true, antialias: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: true },
    }).then(() => {
      const store = root.render(<Moving box={box} {...first} />);
      resize = new ResizeObserver(() => {
        const { width, height } = measure();
        if (width && height) store.getState().setSize(width, height);
      });
      resize.observe(box);
    }).catch((err: unknown) => first.onGiveUp(err instanceof Error ? err.message : String(err)));

    return () => {
      resize?.disconnect();
      canvas.removeEventListener("webglcontextlost", lost); // taking the scene down gives the context back, which is not a failure
      root.unmount();
      canvas.remove();
    };
  }, [first]);

  return <div ref={host} className="kb-3d" />;
}
