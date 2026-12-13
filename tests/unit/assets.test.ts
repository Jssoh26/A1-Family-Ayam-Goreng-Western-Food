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

  it("only suggests dishes that exist in the seeded menu", () => {
    const seed = readFileSync(path.join(root, "supabase/migrations/20261210000004_reference_data.sql"), "utf8");
    for (const p of PHOTO_LIBRARY.filter((x) => x.suggestedSlug)) expect(seed, p.suggestedSlug!).toContain(`'${p.suggestedSlug}'`);
  });

  it("the menu-photo migration attaches only library photos, as illustrative, to their suggested dishes", () => {
    const sql = readFileSync(path.join(root, "supabase/migrations/20261213000002_menu_photos.sql"), "utf8");
    const rows = [...sql.matchAll(/\('([a-z0-9-]+)', '(\/brand\/menu\/[^']+)'/g)].map((m) => ({ slug: m[1], path: m[2] }));
    const suggested = PHOTO_LIBRARY.filter((p) => p.suggestedSlug);
    expect(rows).toHaveLength(suggested.length);
    for (const r of rows) expect(suggested.find((p) => libraryPath(p) === r.path)?.suggestedSlug).toBe(r.slug);
    expect(sql).toMatch(/true, false, v\.width/); // is_cover = true, is_real_photo = false
    expect(sql).toMatch(/where not exists \(select 1 from app\.menu_item_images i where i\.menu_item_id = m\.id\)/);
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
