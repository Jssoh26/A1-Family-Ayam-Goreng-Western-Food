import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The header's brand name must stay ONE line in ONE style. The browser tests (tests/e2e/header.spec.ts) measure the real thing at every width;
 * these keep the markup and the stylesheet from drifting back to the old two-part, two-size name.
 */
const header = readFileSync("src/components/site/SiteHeader.tsx", "utf8");
const css = readFileSync("src/app/globals.css", "utf8");
const rule = (selector: string) => {
  const found = css.match(new RegExp(`(?:^|\\n)\\s*${selector.replace(/[.]/g, "\\.")}\\s*\\{([^}]*)\\}`));
  return found ? found[1] : "";
};

describe("header brand name", () => {
  it("is a single piece of text in a single element (so one font, one size, one weight)", () => {
    const names = header.match(/<span className="brand-name[^"]*">([^<]*)<\/span>/g) ?? [];
    expect(names).toHaveLength(1);
    expect(names[0]).toContain(">A1 Family Ayam Goreng &amp; Western Food<");
    // No second size or second font for part of the name.
    expect(header).not.toMatch(/Ayam Goreng &amp; Western Food<\/span>\s*<\/span>\s*<\/Link>[\s\S]*text-\[0\.62rem\]/);
    expect(header).not.toMatch(/lang="ms" className="block/);
  });

  it("never wraps, and scales with the room it is given on phones but has one fixed size from 640px", () => {
    const base = rule(".brand-name");
    expect(base).toMatch(/white-space:\s*nowrap/);
    expect(base).toMatch(/font-size:\s*clamp\([^)]*cqi[^)]*\)/); // fits the room the bar leaves it
    expect(base).toMatch(/font-size:\s*0\.6875rem;\s*font-size:\s*clamp/); // a plain fallback comes first
    const wide = css.slice(css.indexOf(".brand-box { flex: 1 1 0;"));
    expect(wide).toMatch(/@media \(min-width: 640px\)\s*\{[^}]*\.brand-box\s*\{[^}]*container-type:\s*normal/);
    expect(wide).toMatch(/@media \(min-width: 640px\)[\s\S]*?\.brand-name\s*\{\s*font-size:\s*1\.125rem/);
  });

  it("gives phones the room: the header language button is hidden under 480px and the menu panel lists the languages first there", () => {
    expect(header).toMatch(/<LanguageMenu[^>]*max-\[480px\]:hidden/);
    expect(header).toMatch(/min-\[480px\]:hidden[^"]*">\{languages\}/); // top of the panel, phones only
    expect(header).toMatch(/max-\[480px\]:hidden">\{languages\}/); // bottom of the panel, everywhere else
  });
});
