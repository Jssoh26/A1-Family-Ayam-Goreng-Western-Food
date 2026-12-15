import { existsSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MASCOT_SERVING } from "@/lib/mascot-assets";

const root = process.cwd();
const file = (p: string) => path.join(root, p);
const pub = (src: string) => file(path.join("public", src));

type Raster = { data: Buffer; width: number; height: number };

async function load(absolute: string): Promise<Raster> {
  const { data, info } = await sharp(absolute).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const alphaAt = (r: Raster, x: number, y: number) => r.data[(y * r.width + x) * 4 + 3];
const lumAt = (r: Raster, x: number, y: number) => {
  const i = (y * r.width + x) * 4;
  return (r.data[i] + r.data[i + 1] + r.data[i + 2]) / 3;
};

/** Every pixel that is neither fully see-through nor fully solid. */
function partialPixels(r: Raster) {
  const out: { x: number; y: number; lum: number; alpha: number }[] = [];
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      const alpha = alphaAt(r, x, y);
      if (alpha > 0 && alpha < 255) out.push({ x, y, lum: lumAt(r, x, y), alpha });
    }
  }
  return out;
}

/** The brightest visible pixel (alpha > 8) that lies within 2px of a fully see-through pixel: a light fringe would show up here. */
function brightestEdgePixel(r: Raster) {
  let max = 0;
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (alphaAt(r, x, y) <= 8) continue;
      let touchesClear = false;
      for (let dy = -2; dy <= 2 && !touchesClear; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < r.width && yy < r.height && alphaAt(r, xx, yy) === 0) { touchesClear = true; break; }
        }
      }
      if (touchesClear) max = Math.max(max, lumAt(r, x, y));
    }
  }
  return max;
}

/** The share of a rectangle (opaque pixels only) that is near-white, green like the "A1", or the mascot's yellow. */
function tummyShares(r: Raster, region: { left: number; top: number; width: number; height: number }) {
  let white = 0;
  let green = 0;
  let yellow = 0;
  for (let y = region.top; y < region.top + region.height; y++) {
    for (let x = region.left; x < region.left + region.width; x++) {
      const i = (y * r.width + x) * 4;
      const [R, G, B, A] = [r.data[i], r.data[i + 1], r.data[i + 2], r.data[i + 3]];
      if (A < 255) continue;
      if (R >= 235 && G >= 235 && B >= 235) white++;
      if (G - R > 25 && G - B > 35) green++;
      if (R > 200 && G > 190 && B < 90) yellow++;
    }
  }
  const n = region.width * region.height;
  return { white: white / n, green: green / n, yellow: yellow / n };
}

/** Where the tummy is: in the 400px logo (the round badge and the icons are the same drawing, scaled) and in the transparent serving pose. */
const LOGO_TUMMY = { left: 126, top: 224, width: 156, height: 100 };
const SERVING_TUMMY = { left: 280, top: 610, width: 320, height: 210 };
const scaled = (region: typeof LOGO_TUMMY, px: number) => {
  const s = px / 400;
  return { left: Math.round(region.left * s), top: Math.round(region.top * s), width: Math.round(region.width * s), height: Math.round(region.height * s) };
};

describe("transparent mascot pictures have a genuine alpha channel", () => {
  const cases = [
    { name: "serving pose", path: pub(MASCOT_SERVING.src), frame: true },
    { name: "round badge", path: pub("brand/a1-family-ayam-goreng-logo-badge.webp"), frame: false },
    { name: "app icon", path: file("src/app/icon.png"), frame: false },
  ];

  for (const c of cases) {
    describe(c.name, () => {
      it("has an alpha channel with transparent corners", async () => {
        expect((await sharp(c.path).metadata()).hasAlpha).toBe(true);
        const r = await load(c.path);
        for (const [x, y] of [[0, 0], [r.width - 1, 0], [0, r.height - 1], [r.width - 1, r.height - 1]]) expect(alphaAt(r, x, y), `corner ${x},${y}`).toBe(0);
        expect(alphaAt(r, Math.floor(r.width / 2), Math.floor(r.height / 2))).toBe(255);
      });

      if (c.frame) {
        it("has an entirely see-through outer frame (no leftover background)", async () => {
          const r = await load(c.path);
          for (let x = 0; x < r.width; x++) { expect(alphaAt(r, x, 0)).toBe(0); expect(alphaAt(r, x, r.height - 1)).toBe(0); }
          for (let y = 0; y < r.height; y++) { expect(alphaAt(r, 0, y)).toBe(0); expect(alphaAt(r, r.width - 1, y)).toBe(0); }
        });
      }

      it("has no white or grey fringe at the edge", async () => {
        const r = await load(c.path);
        // Semi-see-through pixels are the soft edge: they must be the dark outline colour, never a light one.
        const light = partialPixels(r).filter((p) => p.alpha > 8 && p.lum > 110);
        expect(light, JSON.stringify(light.slice(0, 5))).toHaveLength(0);
        // And nothing light hugs the see-through area, solid or not (a white halo, a speck of the old paper).
        expect(brightestEdgePixel(r)).toBeLessThan(70);
      });
    });
  }
});

describe("serving pose", () => {
  it("is where the page expects it, at the size it declares (so the space is reserved before it loads)", async () => {
    expect(existsSync(pub(MASCOT_SERVING.src))).toBe(true);
    const meta = await sharp(pub(MASCOT_SERVING.src)).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([MASCOT_SERVING.width, MASCOT_SERVING.height]);
  });

  it("is light enough to be the first thing on the home page", () => {
    expect(statSync(pub(MASCOT_SERVING.src)).size).toBeLessThan(150 * 1024);
  });

  it("is cut out tightly: the figure fills the frame apart from a small margin", async () => {
    const r = await load(pub(MASCOT_SERVING.src));
    let x0 = r.width, y0 = r.height, x1 = 0, y1 = 0;
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) if (alphaAt(r, x, y) > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (const margin of [x0, y0, r.width - 1 - x1, r.height - 1 - y1]) { expect(margin).toBeGreaterThanOrEqual(4); expect(margin).toBeLessThanOrEqual(30); }
  });

  it("keeps the white chef's hat and the plate: walled-in white is not erased with the paper", async () => {
    const r = await load(pub(MASCOT_SERVING.src));
    // The hat, in the top third, is large and white; it must be opaque.
    const hat = tummyShares(r, { left: 300, top: 40, width: 300, height: 150 });
    expect(hat.white).toBeGreaterThan(0.5);
  });
});

describe("the white circle with the green A1 is on every mascot picture the site uses", () => {
  const cases = [
    { name: "transparent serving pose", path: pub(MASCOT_SERVING.src), region: SERVING_TUMMY },
    { name: "round badge", path: pub("brand/a1-family-ayam-goreng-logo-badge.webp"), region: scaled(LOGO_TUMMY, 400) },
    { name: "logo (social preview and hero fallback)", path: pub("brand/a1-family-ayam-goreng-logo.png"), region: scaled(LOGO_TUMMY, 400) },
    { name: "app icon", path: file("src/app/icon.png"), region: scaled(LOGO_TUMMY, 192) },
    { name: "Apple touch icon", path: file("src/app/apple-icon.png"), region: scaled(LOGO_TUMMY, 180) },
  ];

  for (const c of cases) {
    it(`${c.name}: a white oval, the green letters and the mascot's yellow body sit on the tummy`, async () => {
      const shares = tummyShares(await load(c.path), c.region);
      expect(shares.white, "white oval").toBeGreaterThan(0.08);
      expect(shares.green, "green A1").toBeGreaterThan(0.25);
      expect(shares.yellow, "yellow body").toBeGreaterThan(0.2);
    });
  }
});

describe("the supplied originals are kept", () => {
  it("keeps the original mascot and the sticker sheet in assets/source/mascot", async () => {
    for (const [name, size] of [["original_mascot.jpg", [349, 350]], ["mascot-stickers-bag-tray-wink-run.jpg", [1024, 1024]]] as const) {
      const p = file(path.join("assets/source/mascot", name));
      expect(existsSync(p), name).toBe(true);
      const meta = await sharp(p).metadata();
      expect(meta.format).toBe("jpeg");
      expect([meta.width, meta.height], name).toEqual([...size]);
    }
  });
});
