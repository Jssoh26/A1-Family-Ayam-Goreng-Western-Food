/**
 * Is a 3D scene a good idea on this device? Asked before any 3D code is downloaded, so a "no" costs the visitor nothing: they keep the
 * drawing. A "no" is final for the page; the answer cannot change while it is open.
 */
type Hints = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

let answer: boolean | null = null;

export function canDraw3D(nav: Hints = navigator, newCanvas: () => HTMLCanvasElement = () => document.createElement("canvas")): boolean {
  answer ??= check(nav, newCanvas);
  return answer;
}

export function check(nav: Hints, newCanvas: () => HTMLCanvasElement): boolean {
  if (nav.connection?.saveData) return false; // the visitor asked their browser to use less data
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return false; // a very small phone (only some browsers say)
  try {
    // three.js needs WebGL 2. "Major performance caveat" means the browser would draw without a graphics chip, which is too slow.
    const gl = newCanvas().getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // browsers allow only a few at a time: give this one straight back
    return Boolean(gl);
  } catch {
    return false;
  }
}
