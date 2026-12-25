"use client";
import { useId, useSyncExternalStore } from "react";
import { motionState, setMotion, subscribeMotion, type MotionState } from "@/lib/motion-pref";

const onServer = (): MotionState => "on"; // the server cannot know; the site's default is "on"

/**
 * The footer's "Motion & 3D" switch: ONE control for every animation and the 3D picture, on by default (lib/motion-pref.ts holds the rule).
 * - Its look follows `data-motion` on <html> (globals.css), which is set before the first paint, so it never shows the wrong side first.
 * - A real switch for assistive technology (role="switch" + aria-checked). The whole row is the button, at least 44px tall on touch screens.
 * - On a device that asks websites for less motion the site starts calm, and one line says so: otherwise it would only look "broken".
 *   Pressing the switch overrules the device, for this site only.
 * - Without JavaScript there is nothing to switch, so it is not shown.
 */
export function MotionSwitch({ label, deviceHint, className = "" }: { label: string; deviceHint: string; className?: string }) {
  const state = useSyncExternalStore(subscribeMotion, motionState, onServer);
  const hint = useId();
  return (
    <div className={`motion-switch ${className}`}>
      <button type="button" role="switch" aria-checked={state === "on"} aria-describedby={state === "device" ? hint : undefined}
        onClick={() => setMotion(state === "on" ? "off" : "on")}
        className="group/switch inline-flex min-h-9 items-center gap-3 text-left transition-colors duration-200 hover:text-cream pointer-coarse:min-h-11 [-webkit-tap-highlight-color:transparent]">
        <span>{label}</span>
        <span aria-hidden className="motion-track"><span className="motion-knob" /></span>
      </button>
      {state === "device" && <p id={hint} className="mt-1 max-w-64 text-xs leading-snug text-cream/60">{deviceHint}</p>}
    </div>
  );
}
