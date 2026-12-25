import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOTION_KEY, MOTION_SCRIPT, isCalm } from "@/lib/motion-pref";

/** Runs the inline script the way a browser does, with a made-up visitor, and returns what it wrote on <html>. */
function runScript({ stored, device, storageFails = false, noMatchMedia = false }: { stored: string | null; device: boolean; storageFails?: boolean; noMatchMedia?: boolean }) {
  const written: Record<string, string> = {};
  const localStorage = { getItem: (k: string) => { if (storageFails) throw new Error("blocked"); return k === MOTION_KEY ? stored : null; } };
  const matchMedia = noMatchMedia ? undefined : (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" && device });
  const document = { documentElement: { setAttribute: (k: string, v: string) => { written[k] = v; } } };
  new Function("localStorage", "matchMedia", "document", MOTION_SCRIPT)(localStorage, matchMedia, document);
  return written["data-motion"];
}

describe("the one motion setting", () => {
  it("is on by default, follows a device that asks for less motion, and always lets the visitor's own choice win", () => {
    expect(isCalm(null, false)).toBe(false);
    expect(isCalm(null, true)).toBe(true);
    expect(isCalm("on", false)).toBe(false);
    expect(isCalm("on", true)).toBe(false);
    expect(isCalm("off", false)).toBe(true);
    expect(isCalm("off", true)).toBe(true);
  });

  it("the script that runs before the first paint follows exactly the same rule", () => {
    for (const stored of [null, "on", "off"] as const)
      for (const device of [false, true])
        expect(runScript({ stored, device }), `stored ${stored}, device asks for less: ${device}`).toBe(isCalm(stored, device) ? "off" : "on");
  });

  it("the script ignores a damaged value and survives a browser that blocks storage or lacks matchMedia", () => {
    expect(runScript({ stored: "banana", device: false })).toBe("on");
    expect(runScript({ stored: "", device: true })).toBe("off");
    expect(runScript({ stored: "off", device: false, storageFails: true })).toBe("on");
    expect(runScript({ stored: "on", device: true, storageFails: true })).toBe("off");
    expect(runScript({ stored: null, device: false, noMatchMedia: true })).toBe("on");
    expect(runScript({ stored: "off", device: false, noMatchMedia: true })).toBe("off");
  });

  it("the script cannot break out of its <script> element", () => {
    expect(MOTION_SCRIPT).not.toContain("<"); // so neither </script> nor <!-- can appear in it
  });

  // Two answers to the same question would leave the site half on and half off (for example the cursor still trailing after the switch was turned off).
  it("nothing on the public site asks the device directly: every check goes through the one setting", () => {
    const files = ["src/components/site", "src/lib", "src/app/[lang]"].flatMap((dir) =>
      readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(dir, f)));
    expect(files.length).toBeGreaterThan(50);
    for (const file of files) {
      if (file.endsWith("motion-pref.ts")) continue;
      expect(readFileSync(file, "utf8"), file).not.toMatch(/matchMedia\([^)]*prefers-reduced-motion/);
    }
  });

  it("the stylesheet asks the device in one place only: where the setting has not been worked out (the admin, or no JavaScript)", () => {
    const css = readFileSync("src/app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const media = [...css.matchAll(/@media[^{]*prefers-reduced-motion[^{]*\{\s*([^{]*)\{/g)].map((m) => m[1].trim());
    expect(media).toEqual(["html:not([data-motion])"]);
    expect(css).toMatch(/@custom-variant motion-reduce \(html\[data-motion="off"\] &\)/);
  });
});
