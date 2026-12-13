// Renders the home-page hero loop (public/brand/hero/*) from the owner's genuine photos.
// reel.html computes every frame as a pure function of time, so the loop has no jump.
// Usage: node scripts/hero-reel/render.mjs [fps] [outDir], then encode (see docs/HERO_ANIMATION.md):
//   ffmpeg -framerate 24 -i <outDir>/f%04d.png -c:v libx264 -crf 25 -preset veryslow -pix_fmt yuv420p -movflags +faststart -an public/brand/hero/hero-800.mp4
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
(async () => {
  const fps = Number(process.argv[2] || 24), T = 12;
  const out = process.argv[3] || path.join(os.tmpdir(), "a1-hero-frames");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  await page.goto("file://" + path.join(__dirname, "reel.html"));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  const n = fps * T;
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.renderAt(t), i / fps);
    await page.screenshot({ path: path.join(out, `f${String(i).padStart(4, "0")}.png`), clip: { x: 0, y: 0, width: 800, height: 600 } });
  }
  await browser.close();
  console.log("frames", n);
})();
