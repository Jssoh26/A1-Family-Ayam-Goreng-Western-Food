/**
 * "Motion & 3D": one setting for the whole public site. It is on by default and switched off in the footer (MotionSwitch.tsx).
 *
 * The answer lives in ONE place: `data-motion` on <html>, "on" or "off". The stylesheet reads it (globals.css, "Calm version") and so
 * does everything in JavaScript that moves something (`calmMotion` below). Nothing else may ask the device directly, or the site could
 * be half on and half off.
 *  - MOTION_SCRIPT runs in the page's <head> (root layout), before anything is painted, so nothing starts moving and then stops.
 *  - The choice is kept in this browser only (localStorage). It is never sent anywhere, and it is listed in the Privacy Policy.
 *  - It applies to every page and language, survives a reload, and reaches other open tabs.
 */
export const MOTION_KEY = "a1_motion";
export type MotionChoice = "on" | "off";
/** What the footer switch shows: on, off because the visitor chose it, or off because their device asks for less motion. */
export type MotionState = "on" | "off" | "device";

const DEVICE = "(prefers-reduced-motion: reduce)";

/** THE RULE. The visitor's own choice wins; without one, the site is calm only when the device asks for less motion. */
export const isCalm = (choice: MotionChoice | null, deviceAsksForLess: boolean): boolean => (choice ? choice === "off" : deviceAsksForLess);

/** The same rule, small enough to run inline before the first paint. tests/unit/motion-pref.test.ts runs it against `isCalm`. */
export const MOTION_SCRIPT = `(function(){var c=null,r=false;try{c=localStorage.getItem(${JSON.stringify(MOTION_KEY)})}catch(e){}try{r=matchMedia(${JSON.stringify(DEVICE)}).matches}catch(e){}if(c!=="on"&&c!=="off")c=null;document.documentElement.setAttribute("data-motion",(c?c==="off":r)?"off":"on")})()`;

let unsaved: MotionChoice | null = null; // the choice for this page only, when the browser refuses to store it (some private windows)

function storedChoice(): MotionChoice | null {
  try {
    const v = localStorage.getItem(MOTION_KEY);
    return v === "on" || v === "off" ? v : unsaved;
  } catch {
    return unsaved;
  }
}

const deviceAsksForLess = () => window.matchMedia(DEVICE).matches;

const listeners = new Set<() => void>();
let watching = false;

/** Works the answer out again and, if it changed, writes it to the page and tells everything that moves. */
function refresh(tellEveryone = false): void {
  const next = isCalm(storedChoice(), deviceAsksForLess()) ? "off" : "on";
  const root = document.documentElement;
  const changed = root.dataset.motion !== next;
  if (changed) root.dataset.motion = next;
  if (changed || tellEveryone) for (const listener of [...listeners]) listener();
}

/** Follows the device's setting and other tabs, from the first subscriber on. */
function watch(): void {
  if (watching) return;
  watching = true;
  window.matchMedia(DEVICE).addEventListener("change", () => refresh(true));
  window.addEventListener("storage", (e) => { if (e.key === MOTION_KEY || e.key === null) refresh(true); });
  refresh(); // the inline script has done this already; this only repairs a page that somehow arrived without it
}

/**
 * Shaped like `matchMedia("(prefers-reduced-motion: reduce)")`: `matches` is true when the site must keep still.
 * Use this instead of asking the device, so the footer switch is always obeyed.
 */
export const calmMotion = {
  get matches(): boolean {
    if (typeof document === "undefined") return false;
    const state = document.documentElement.dataset.motion;
    return state ? state === "off" : deviceAsksForLess();
  },
  addEventListener(_type: "change", listener: () => void): void {
    listeners.add(listener);
    watch();
  },
  removeEventListener(_type: "change", listener: () => void): void {
    listeners.delete(listener);
  },
};

/** For React's useSyncExternalStore. */
export function subscribeMotion(listener: () => void): () => void {
  calmMotion.addEventListener("change", listener);
  return () => calmMotion.removeEventListener("change", listener);
}

export function motionState(): MotionState {
  if (!calmMotion.matches) return "on";
  return storedChoice() === "off" ? "off" : "device";
}

/** Saves the visitor's choice and applies it at once, everywhere on the page and in other open tabs. */
export function setMotion(choice: MotionChoice): void {
  try {
    localStorage.setItem(MOTION_KEY, choice);
    unsaved = null;
  } catch {
    unsaved = choice;
  }
  refresh(true);
}
