// Rebuilds the transparent mascot pose(s) in public/brand/mascot/ from the supplied originals in assets/source/mascot/.
//
//   node scripts/build-mascot.mjs                               writes the web files
//   MASCOT_DEBUG_DIR=/some/folder node scripts/build-mascot.mjs also writes check images (magenta, cream, charcoal, 4x zoom)
//
// What it does to a sticker from the supplied sheet:
//   1. Cuts the figure out of its off-white background with a flood fill from the outside. The figure is closed in by its black
//      outline, so everything inside it (the white chef's hat, the eye highlights, the plate) is kept, and nothing is erased by colour alone.
//   2. Removes the sticker's white die-cut border (it is outside the outline) and rebuilds the outline's soft edge as black with a real alpha ramp,
//      so there is no white or grey fringe on any background.
//   3. Adds the original mascot's tummy: the white oval and the green "A1" are taken from the real artwork (original_mascot.jpg's
//      400px copy in public/brand) by colour, so the yellow of the pose stays the pose's own yellow.
//   4. Scales to 2x (the sticker is only ~450px) and writes a WebP with a genuine alpha channel.
//
// The supplied files are never modified. Needs `sharp` (already installed with Next.js).
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "assets/source/mascot");
const OUT = path.join(ROOT, "public/brand/mascot");
const DEBUG = process.env.MASCOT_DEBUG_DIR;

/** The poses to build. `box` is where the sticker sits on its sheet; `tummy` is where the belly artwork goes, in sheet pixels. */
export const POSES = [
  {
    file: "a1-family-mascot-serving.webp",
    sheet: "mascot-stickers-bag-tray-wink-run.jpg", // top right: waving, with a tray of burger and fries
    box: { left: 520, top: 0, width: 504, height: 530 },
    tummy: { cx: 759, cy: 372, width: 150 },
    // Gaps that show the background through the drawing (the sticker's white border fills them): a point inside each, in box pixels.
    // Here: the sliver under the tray, between it and the hand.
    holes: [[336, 303]],
  },
];

const BACKGROUND_FROM = 205; // a pixel whose channels are all at least this is "paper" (the sheet and the sticker's white border)
const SCALE = 2;

// ---------------------------------------------------------------------------------------------------------------- helpers
async function readRgb(file, extract) {
  let img = sharp(file).removeAlpha();
  if (extract) img = img.extract(extract);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

const lum = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
const sat = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);

/** Marks everything that can be reached from the picture's border through "paper" pixels. */
function floodPaper(d, w, h) {
  const paper = (p) => d[p * 3] >= BACKGROUND_FROM && d[p * 3 + 1] >= BACKGROUND_FROM && d[p * 3 + 2] >= BACKGROUND_FROM;
  const bg = new Uint8Array(w * h);
  const stack = [];
  const push = (p) => { if (!bg[p] && paper(p)) { bg[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p / w) | 0;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  return bg;
}

/** Adds to `bg` the paper-coloured area around pixel `seed` (for gaps that are walled in by the drawing). */
function floodFrom(d, w, h, bg, seed) {
  const paper = (p) => d[p * 3] >= BACKGROUND_FROM && d[p * 3 + 1] >= BACKGROUND_FROM && d[p * 3 + 2] >= BACKGROUND_FROM;
  if (!paper(seed)) throw new Error(`hole seed ${seed % w},${(seed / w) | 0} is not on a light pixel`);
  const stack = [seed];
  bg[seed] = 1;
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p / w) | 0;
    for (const q of [x > 0 && p - 1, x < w - 1 && p + 1, y > 0 && p - w, y < h - 1 && p + w]) {
      if (q !== false && !bg[q] && paper(q)) { bg[q] = 1; stack.push(q); }
    }
  }
}

/** Connected groups of pixels for which `on(p)` is true (4-connected). */
function groups(w, h, on) {
  const seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !on(s)) continue;
    const stack = [s], cells = [];
    seen[s] = 1;
    while (stack.length) {
      const p = stack.pop(); cells.push(p);
      const x = p % w, y = (p / w) | 0;
      for (const q of [x > 0 && p - 1, x < w - 1 && p + 1, y > 0 && p - w, y < h - 1 && p + w]) {
        if (q !== false && !seen[q] && on(q)) { seen[q] = 1; stack.push(q); }
      }
    }
    out.push(cells);
  }
  return out;
}

const near = (mask, w, h, p, r) => {
  const x = p % w, y = (p / w) | 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < w && yy < h && mask[yy * w + xx]) return true;
  }
  return false;
};

// ---------------------------------------------------------------------------------------------------------------- 1 + 2: cut out
/** Returns RGBA for the figure alone, cropped to its edges (plus `pad`), with report data for the checks. */
export function cutOut(d, w, h, holes = [], pad = 6) {
  const bg = floodPaper(d, w, h);
  for (const [hx, hy] of holes) floodFrom(d, w, h, bg, hy * w + hx);
  // Drop specks of JPEG noise that are not part of the figure (anything not connected to the big shape).
  const figure = groups(w, h, (p) => !bg[p]).sort((a, b) => b.length - a.length);
  const keep = new Uint8Array(w * h);
  for (const p of figure[0]) keep[p] = 1;
  for (let p = 0; p < w * h; p++) if (!keep[p]) bg[p] = 1;

  // Typical paper level and outline colour (used to rebuild the soft outer edge).
  let paperSum = 0, paperN = 0, ol = [0, 0, 0], olN = 0;
  for (let p = 0; p < w * h; p++) {
    if (bg[p]) { if (near(keep, w, h, p, 3)) continue; paperSum += lum(d, p * 3); paperN++; }
    else if (lum(d, p * 3) < 55 && sat(d, p * 3) < 40) { ol[0] += d[p * 3]; ol[1] += d[p * 3 + 1]; ol[2] += d[p * 3 + 2]; olN++; }
  }
  const paperLum = paperSum / Math.max(1, paperN);
  const outline = ol.map((v) => Math.round(v / Math.max(1, olN)));
  const outlineLum = (outline[0] + outline[1] + outline[2]) / 3;

  const rgba = Buffer.alloc(w * h * 4);
  let edge = 0;
  for (let p = 0; p < w * h; p++) {
    const i = p * 3, o = p * 4;
    if (bg[p]) continue; // fully transparent
    let a = 255, r = d[i], g = d[i + 1], b = d[i + 2];
    // The outer rim of the outline: grey ramp between the black outline and the white sticker border -> black with a real alpha.
    if (near(bg, w, h, p, 1) && sat(d, i) < 60) {
      a = Math.round(255 * Math.min(1, Math.max(0, (paperLum - lum(d, i)) / (paperLum - outlineLum))));
      [r, g, b] = outline;
      edge++;
    } else if (near(bg, w, h, p, 2) && sat(d, i) < 60 && lum(d, i) > outlineLum + 40) {
      // A grey speck of the sticker's white border that stuck to the second row of the outline (JPEG noise): it is part of the outline.
      [r, g, b] = outline;
      edge++;
    }
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a;
  }

  // Bounding box of what is visible.
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let p = 0; p < w * h; p++) if (rgba[p * 4 + 3] > 8) { const x = p % w, y = (p / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);

  // Light areas that are walled in by the figure (the hat, eye highlights, the plate): reported so they can be checked by eye.
  const closed = groups(w, h, (p) => !bg[p] && d[p * 3] >= BACKGROUND_FROM && d[p * 3 + 1] >= BACKGROUND_FROM && d[p * 3 + 2] >= BACKGROUND_FROM)
    .filter((c) => c.length >= 30).map((c) => {
      let sx = 0, sy = 0; for (const p of c) { sx += p % w; sy += (p / w) | 0; }
      return { area: c.length, at: [Math.round(sx / c.length), Math.round(sy / c.length)] };
    }).sort((a, b) => b.area - a.area);

  return { rgba, w, h, crop: { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }, outline, paperLum, edge, closed };
}

// ---------------------------------------------------------------------------------------------------------------- 3: the tummy
/** The white oval and green "A1" from the original artwork, as RGBA (transparent over the yellow body). */
export async function tummyArt() {
  const region = { left: 126, top: 224, width: 156, height: 100 }; // in the 400px logo; clear of the beak and wattle above
  const { data: d, w, h } = await readRgb(path.join(ROOT, "public/brand/a1-family-ayam-goreng-logo.png"), region);
  // The body's own yellow, measured from the artwork (it is flat).
  let yr = 0, yg = 0, yb = 0, yn = 0;
  for (let p = 0; p < w * h; p++) {
    const i = p * 3;
    if (d[i] > 200 && d[i + 1] > 190 && d[i + 2] < 90) { yr += d[i]; yg += d[i + 1]; yb += d[i + 2]; yn++; }
  }
  const Y = [yr / yn, yg / yn, yb / yn];
  const isYellow = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 3;
    isYellow[p] = Math.hypot(d[i] - Y[0], d[i + 1] - Y[1], d[i + 2] - Y[2]) < 42 ? 1 : 0;
  }
  // What belongs to the tummy: the green letters, and the white oval behind them (white areas that do not run out to the region's edge:
  // the ones that do are the badge's white border around the body). Their black outlines come with them (dark pixels within 3px), nothing else does.
  const green = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) { const i = p * 3; if (d[i + 1] - d[i] > 25 && d[i + 1] - d[i + 2] > 35) green[p] = 1; }
  const whiteCells = groups(w, h, (p) => !isYellow[p] && lum(d, p * 3) > 225 && sat(d, p * 3) < 35);
  const core = Uint8Array.from(green);
  for (const c of whiteCells) {
    if (c.length < 12) continue;
    const touchesEdge = c.some((p) => { const x = p % w, y = (p / w) | 0; return x === 0 || y === 0 || x === w - 1 || y === h - 1; });
    if (!touchesEdge) for (const p of c) core[p] = 1;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    const i = p * 3, o = p * 4;
    let a = 255, r = d[i], g = d[i + 1], b = d[i + 2];
    // Inside the letters/oval, or on their dark outline (within 3px). Light pixels outside them are the badge's white border: not ours.
    if (isYellow[p] || !(core[p] || (lum(d, i) < 100 && near(core, w, h, p, 3)))) a = 0;
    else if (near(isYellow, w, h, p, 1)) {
      // Rim against the yellow: how far along the way from yellow to the colour it is going to (black outline or white).
      const C = lum(d, i) > 215 ? [255, 255, 255] : [24, 22, 20];
      const v = [d[i] - Y[0], d[i + 1] - Y[1], d[i + 2] - Y[2]], u = [C[0] - Y[0], C[1] - Y[1], C[2] - Y[2]];
      const t = Math.min(1, Math.max(0, (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2])));
      a = Math.round(255 * t); [r, g, b] = C;
    }
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a;
  }
  // Tight box around what is visible.
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let p = 0; p < w * h; p++) if (rgba[p * 4 + 3] > 40) { const x = p % w, y = (p / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { rgba, w, h, crop: { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }, yellow: Y.map(Math.round) };
}

// ---------------------------------------------------------------------------------------------------------------- build
export async function buildPose(pose) {
  const { data, w, h } = await readRgb(path.join(SRC, pose.sheet), pose.box);
  const cut = cutOut(data, w, h, pose.holes);
  const tummy = await tummyArt();

  // Crop the figure, then place the tummy on it.
  const figure = await sharp(cut.rgba, { raw: { width: w, height: h, channels: 4 } }).extract(cut.crop).png().toBuffer();
  const sprite = await sharp(tummy.rgba, { raw: { width: tummy.w, height: tummy.h, channels: 4 } }).extract(tummy.crop)
    .resize({ width: pose.tummy.width, kernel: "lanczos3" }).png().toBuffer();
  const spriteMeta = await sharp(sprite).metadata();
  const left = Math.round(pose.tummy.cx - pose.box.left - cut.crop.left - spriteMeta.width / 2);
  const top = Math.round(pose.tummy.cy - pose.box.top - cut.crop.top - spriteMeta.height / 2);
  const composed = await sharp(figure).composite([{ input: sprite, left, top }]).png().toBuffer();

  // 2x, with a light sharpen so the outline stays crisp, then WebP with a full-quality alpha channel.
  const meta = await sharp(composed).metadata();
  const final = sharp(composed).resize({ width: meta.width * SCALE, kernel: "lanczos3" }).sharpen({ sigma: 0.7, m1: 0.6, m2: 1.2 });
  const webp = await final.clone().webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: false }).toBuffer();

  if (DEBUG) {
    mkdirSync(DEBUG, { recursive: true });
    const png = await final.clone().png().toBuffer();
    const fm = await sharp(png).metadata();
    for (const [name, bg] of [["magenta", "#ff00ff"], ["cream", "#fff8ea"], ["charcoal", "#1d1a16"], ["white", "#ffffff"]]) {
      await sharp(png).flatten({ background: bg }).toFile(path.join(DEBUG, `${pose.file}.${name}.png`));
    }
    await sharp(png).flatten({ background: "#ff00ff" }).extract({ left: 0, top: 0, width: Math.min(fm.width, 700), height: Math.min(fm.height, 700) })
      .resize({ width: 1400, kernel: "nearest" }).toFile(path.join(DEBUG, `${pose.file}.zoom-top-left.png`));
    console.log(`${pose.file}: cut ${cut.crop.width}x${cut.crop.height} from the sheet, outline rgb(${cut.outline}), paper ${cut.paperLum.toFixed(0)}, edge px ${cut.edge}, tummy yellow rgb(${tummy.yellow})`);
    console.log("walled-in light areas (area @ centre):", cut.closed.slice(0, 14).map((c) => `${c.area}@${c.at}`).join("  "));
  }
  return { file: pose.file, webp, width: meta.width * SCALE, height: meta.height * SCALE };
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  mkdirSync(OUT, { recursive: true });
  for (const pose of POSES) {
    const built = await buildPose(pose);
    writeFileSync(path.join(OUT, built.file), built.webp);
    console.log(`wrote public/brand/mascot/${built.file}  ${built.width}x${built.height}  ${(built.webp.length / 1024).toFixed(0)} KB`);
  }
}
