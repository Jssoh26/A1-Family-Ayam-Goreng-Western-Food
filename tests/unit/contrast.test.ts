import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STATE_STYLE } from "@/components/site/OutletStatus";

// WCAG 2.2, 1.4.3: small text needs 4.5:1 against what is behind it. These are the pairs the public site uses, worked out from the stylesheet.
const css = readFileSync("src/app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))![1];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex: string) => { const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** `top` at `alpha` over `under`, as one colour. */
const over = (top: string, alpha: number, under: string) => "#" + rgb(top).map((v, i) => Math.round(v * alpha + rgb(under)[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");

const cream = token("cream"), paper = token("paper"), yolk = token("yolk");
const LIGHT = { cream, paper, "the tile pattern": over(yolk, 0.19, cream) };

describe("small text is readable on its background", () => {
  for (const name of ["chili-deep", "leaf-deep", "muted", "ink"]) {
    for (const [where, back] of Object.entries(LIGHT)) it(`${name} on ${where}`, () => expect(contrast(token(name), back)).toBeGreaterThanOrEqual(4.5));
  }
  it("the red label on the yolk band", () => expect(contrast(token("chili-deep"), yolk)).toBeGreaterThanOrEqual(4.5));
  it("white on the red labels, and the red words of a closed outlet on their tint", () => {
    expect(contrast("#ffffff", token("chili-deep"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("chili-deep"), over(token("chili"), 0.12, paper))).toBeGreaterThanOrEqual(4.5);
  });
  it("the numbers on the map's pins", () => { for (const s of Object.values(STATE_STYLE)) expect(contrast("#ffffff", s.pin)).toBeGreaterThanOrEqual(4.5); });
  it("cream and yolk on charcoal", () => { for (const c of [cream, yolk]) expect(contrast(c, token("charcoal"))).toBeGreaterThanOrEqual(4.5); });

  it("the plain red is used for shapes and large numbers only, never for small text", () => {
    const files = ["src/components/site", "src/app/[lang]"].flatMap((dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".tsx")).map((f) => join(dir, f)));
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) for (const [, cls] of readFileSync(file, "utf8").matchAll(/className="([^"]*\btext-chili(?!-)[^"]*)"/g)) expect(cls, file).toMatch(/text-(2xl|3xl|4xl)/);
  });
});
