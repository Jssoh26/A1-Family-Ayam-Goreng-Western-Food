// The Privacy Policy promises things about the code. These tests fail when the code changes and the policy does not.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");
const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join("src", f));
const page = (name: string) => read(`src/app/[lang]/${name}/page.tsx`);
const policy = page("privacy");

describe("what the browser remembers", () => {
  // file → the names it writes. A new entry here needs a new line in the policy's list ("Cookies and what your browser remembers").
  const WRITERS: Record<string, string[]> = {
    "src/components/site/analytics.ts": ["CONSENT_KEY", "VISIT_KEY"],
    "src/components/site/ItemViewTracker.tsx": ["OPENED_PREFIX"],
    "src/lib/motion-pref.ts": ["MOTION_KEY"],
    "src/components/site/LanguageSelector.tsx": ["LOCALE_COOKIE"],
    "src/components/admin/AdminShell.tsx": ["NAV_PIN_COOKIE"],
    "src/lib/auth/session.ts": ["sessionCookieName"],
  };
  it("is written only by the files we know of", () => {
    const writers = files.filter((f) => /(?:local|session)Storage\.setItem\(|document\.cookie\s*=|cookies\(\)\)\.set\(|cookies\.set\(|indexedDB|caches\.open/.test(read(f)));
    expect(writers.sort()).toEqual(Object.keys(WRITERS).sort());
  });
  it("is listed in the policy by the very names the code uses", () => {
    for (const [file, names] of Object.entries(WRITERS)) for (const name of names) {
      expect(read(file), file).toContain(name);
      expect(policy.match(new RegExp(`names=\\{\\[[^\\]]*\\b${name}\\b`)), name).toBeTruthy();
    }
  });
});

describe("how long things are kept", () => {
  it("the policy prints the periods the clean-up uses", () => {
    for (const k of ["enquiryYears", "statisticsMonths", "voucherMonths", "requestDays"]) expect(policy).toContain(`KEEP.${k}`);
    expect(read("src/app/api/cron/maintenance/route.ts")).toContain("enforceRetention(sql)");
  });
});

describe("policy pages", () => {
  const ids = (name: string) => [...page(name).matchAll(/\{ id: "([a-z-]+)", title: /g)].map((m) => m[1]);
  it.each(["privacy", "terms", "notices"])("/%s: every section has its own address", (name) => {
    expect(ids(name).length).toBeGreaterThan(5);
    expect(new Set(ids(name)).size).toBe(ids(name).length);
  });
  it("links into them lead to sections that exist", () => {
    const links = files.flatMap((f) => [...read(f).matchAll(/["'`]\/(privacy|terms|notices)#([a-z-]+)["'`]/g)].map((m) => [m[1], m[2]] as const));
    expect(links.length).toBeGreaterThanOrEqual(2);
    for (const [name, id] of links) expect(ids(name), `/${name}#${id}`).toContain(id);
  });
  it("the consent boxes start empty", () => {
    for (const f of ["src/components/site/ContactForm.tsx", "src/components/site/ConsentBanner.tsx", "src/components/site/AnalyticsChoice.tsx"]) expect(read(f)).not.toMatch(/defaultChecked|\bchecked=/);
  });
});
