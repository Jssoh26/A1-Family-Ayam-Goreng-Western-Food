import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isBundledImage, mediaSrc } from "@/lib/media-src";
import { LIBRARY_DIR, PHOTO_LIBRARY, libraryPath } from "@/lib/photo-library";

const root = process.cwd();
const pub = (p: string) => path.join(root, "public", p);

describe("photo library", () => {
  it("lists every bundled dish photo exactly once, and each file exists", () => {
    const onDisk = readdirSync(pub(LIBRARY_DIR)).sort();
    expect(PHOTO_LIBRARY.map((p) => p.file).sort()).toEqual(onDisk);
    for (const p of PHOTO_LIBRARY) expect(existsSync(pub(libraryPath(p))), p.file).toBe(true);
  });

  it("uses descriptive lowercase-hyphen file names", () => {
    for (const p of PHOTO_LIBRARY) expect(p.file).toMatch(/^a1-family-[a-z0-9]+(-[a-z0-9]+)*\.webp$/);
  });

  it("has alt text and real dimensions for every photo", () => {
    for (const p of PHOTO_LIBRARY) {
      expect(p.alt.length, p.file).toBeGreaterThan(10);
      expect(p.width).toBeGreaterThan(0);
      expect(p.height).toBeGreaterThan(0);
    }
  });

  const seed = readFileSync(path.join(root, "supabase/migrations/20261210000004_reference_data.sql"), "utf8");
  const photos7 = readFileSync(path.join(root, "supabase/migrations/20261214000002_menu_photos.sql"), "utf8");
  const catalogue = readFileSync(path.join(root, "supabase/migrations/20261214000003_dish_catalogue.sql"), "utf8");

  it("every supplied photo is linked to a dish (24 of 24), and each dish has one photo", () => {
    expect(PHOTO_LIBRARY.every((p) => p.suggestedSlug)).toBe(true);
    const slugs = PHOTO_LIBRARY.map((p) => p.suggestedSlug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("the menu-photo migration attaches only library photos, as illustrative, to existing dishes", () => {
    const rows = [...photos7.matchAll(/\('([a-z0-9-]+)', '(\/brand\/menu\/[^']+)'/g)].map((m) => ({ slug: m[1], path: m[2] }));
    expect(rows).toHaveLength(7);
    for (const r of rows) {
      expect(PHOTO_LIBRARY.find((p) => libraryPath(p) === r.path)?.suggestedSlug).toBe(r.slug);
      expect(seed, r.slug).toContain(`'${r.slug}'`);
    }
    expect(photos7).toMatch(/true, false, v\.width/); // is_cover = true, is_real_photo = false
    expect(photos7).toMatch(/where not exists \(select 1 from app\.menu_item_images i where i\.menu_item_id = m\.id\)/);
  });

  it("the catalogue migration adds the other 17 dishes with their own photo, unpriced and flagged for review", () => {
    const rows = [...catalogue.matchAll(/\('([a-z0-9-]+)', '([a-z0-9-]+)', '([^']+)', '([^']+)',[\s\S]*?'(a1-family-[a-z0-9-]+\.webp)', '([^']+)', (\d+), (\d+), \d+\)/g)]
      .map((m) => ({ cat: m[1], slug: m[2], name: m[3], zh: m[4], file: m[5], alt: m[6], w: Number(m[7]), h: Number(m[8]) }));
    expect(rows).toHaveLength(17);
    for (const r of rows) {
      const p = PHOTO_LIBRARY.find((x) => x.file === r.file)!;
      expect(p, r.file).toBeTruthy();
      expect(p.suggestedSlug).toBe(r.slug);
      expect([p.alt, p.labelZh, p.width, p.height]).toEqual([r.alt, r.zh, r.w, r.h]);
      expect(seed, `${r.slug} must be new, not a duplicate`).not.toContain(`'${r.slug}'`);
    }
    // 7 + 17 = every photo, each used once.
    const used = new Set([...photos7.matchAll(/\/brand\/menu\/([a-z0-9-]+\.webp)/g)].map((m) => m[1]).concat(rows.map((r) => r.file)));
    expect(used.size).toBe(PHOTO_LIBRARY.length);
    expect(catalogue.match(/insert into app\.menu_items \(([^)]*)\)/)?.[1]).not.toMatch(/price|description/); // prices and descriptions are not invented
    expect(catalogue).toMatch(/'published', true, true, false/); // published, available, needs_verification, not featured
    expect(catalogue).toMatch(/is_cover, is_real_photo[\s\S]*true, false, i\.w/);
  });
});

describe("logo", () => {
  it("ships the new logo files and no longer serves the old ones from public/", () => {
    expect(existsSync(pub("brand/a1-family-ayam-goreng-logo.png"))).toBe(true);
    expect(existsSync(pub("brand/a1-family-ayam-goreng-logo-badge.webp"))).toBe(true);
    expect(existsSync(pub("brand/a1-logo.png"))).toBe(false);
    expect(existsSync(pub("brand/a1-logo-256.webp"))).toBe(false);
  });

  it("every /brand/ logo reference in the source points to a real file", () => {
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && files.push(path.join(d, e.name))));
    walk(path.join(root, "src"));
    const refs = new Set(files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\/brand\/[a-z0-9-]*logo[a-z0-9-]*\.(?:png|webp)/g)].map((m) => m[0])));
    expect(refs.size).toBeGreaterThan(0);
    for (const r of refs) expect(existsSync(pub(r)), r).toBe(true);
  });
});

describe("mediaSrc", () => {
  it("serves bundled files directly and storage paths through /media", () => {
    expect(mediaSrc("/brand/menu/a1-family-chicken-burger.webp")).toBe("/brand/menu/a1-family-chicken-burger.webp");
    expect(mediaSrc("public/menu/abc.jpg")).toBe("/media/public/menu/abc.jpg");
    expect(isBundledImage("/brand/menu/x.webp")).toBe(true);
    expect(isBundledImage("public/menu/x.webp")).toBe(false);
  });
});
