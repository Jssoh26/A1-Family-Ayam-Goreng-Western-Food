/**
 * The shapes of the hero's 3D burger, built in code: no model files, nothing to download but this script.
 *
 * It is the drawing in HeroKitchen.tsx (BurgerBuilder) given depth: the same six layers, the same proportions and the same colours,
 * so that the drawing can hand over to it without a jump. One unit here is 100 units of the drawing (viewBox 200 x 176), and the
 * middle of the drawing is the origin: x = (drawing x - 100) / 100, y = (88 - drawing y) / 100.
 *
 * Every shape is one closed skin with shared vertices and smooth normals. That matters: the dark outline is the same shape again, a
 * little larger and turned inside out, and any seam would show up as a gap in the line.
 */
import { BufferGeometry, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from "three";

/** One point of an outline that is turned around the vertical axis: distance from the axis, height. */
type Point = readonly [radius: number, height: number];
/** Moves a finished vertex. `angle` is 0 at the front and grows towards the right; `radius` is the outline's own. */
type Shape = (v: Vector3, angle: number, radius: number) => void;

const TAU = Math.PI * 2;
const smoothstep = (lo: number, hi: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** Turns an outline (from the middle of the top, round the outside, to the middle of the bottom) into a closed solid. */
export function turned(outline: readonly Point[], segments: number, shape?: Shape): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const v = new Vector3();
  const rings: { start: number; pole: boolean }[] = [];
  for (const [radius, height] of outline) {
    const pole = radius === 0; // the middle of the top or bottom is one shared point, not a ring of points on top of each other
    rings.push({ start: position.length / 3, pole });
    for (let s = 0; s < (pole ? 1 : segments); s++) {
      const angle = (s / segments) * TAU;
      v.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      shape?.(v, angle, radius);
      position.push(v.x, v.y, v.z);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const above = rings[r];
    const below = rings[r + 1];
    for (let s = 0; s < segments; s++) {
      const n = (s + 1) % segments; // the last one joins the first: no seam
      const a = above.start + (above.pole ? 0 : s);
      const b = above.start + (above.pole ? 0 : n);
      const c = below.start + (below.pole ? 0 : s);
      const d = below.start + (below.pole ? 0 : n);
      if (!above.pole) index.push(a, c, b);
      if (!below.pole) index.push(b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The outline of a flat round slab with rounded edges. `rings` are extra steps across the flat faces, for shapes that bend. */
export function slab(radius: number, top: number, bottom: number, topEdge: number, bottomEdge: number, rings = 1, steps = 6): Point[] {
  const out: Point[] = [[0, top]];
  for (let i = 1; i < rings; i++) out.push([((radius - topEdge) * i) / rings, top]);
  for (let i = 0; i <= steps; i++) {
    const t = ((i / steps) * Math.PI) / 2;
    out.push([radius - topEdge + Math.sin(t) * topEdge, top - topEdge + Math.cos(t) * topEdge]);
  }
  for (let i = 0; i <= steps; i++) {
    const t = ((i / steps) * Math.PI) / 2;
    out.push([radius - bottomEdge + Math.cos(t) * bottomEdge, bottom + bottomEdge - Math.sin(t) * bottomEdge]);
  }
  for (let i = rings - 1; i > 0; i--) out.push([((radius - bottomEdge) * i) / rings, bottom]);
  out.push([0, bottom]);
  return out;
}

/* ---------- The six layers, bottom to top ---------- */

const BUN_TOP = 0.66;
const BUN_FOOT = -0.02;

/** The dome of the top bun: the curve of the drawing (M21 90 C21 46 55 22 100 22), from the top (t = 0) to its foot (t = 1). */
function dome(t: number): { r: number; y: number; nr: number; ny: number } {
  const u = 1 - t;
  const r = 3 * u * u * t * 0.45 + 3 * u * t * t * 0.79 + t * t * t * 0.79;
  const y = u * u * u * BUN_TOP + 3 * u * u * t * BUN_TOP + 3 * u * t * t * 0.42 + t * t * t * BUN_FOOT;
  const dr = 3 * u * u * 0.45 + 6 * u * t * (0.79 - 0.45);
  const dy = 6 * u * t * (0.42 - BUN_TOP) + 3 * t * t * (BUN_FOOT - 0.42);
  const length = Math.hypot(dr, dy) || 1;
  return { r, y, nr: -dy / length, ny: dr / length };
}

export function topBun(): BufferGeometry {
  const outline: Point[] = [[0, BUN_TOP]];
  for (let i = 1; i <= 20; i++) {
    const { r, y } = dome(i / 20);
    outline.push([r, y]);
  }
  for (let i = 1; i <= 5; i++) { // the rounded foot
    const t = ((i / 5) * Math.PI) / 2;
    outline.push([0.71 + Math.cos(t) * 0.08, BUN_FOOT - Math.sin(t) * 0.08]);
  }
  outline.push([0.4, -0.1], [0, -0.1]);
  return turned(outline, 64);
}

export const bottomBun = () => turned(slab(0.73, -0.62, -0.83, 0.035, 0.13, 1, 5), 64);
/** The cut face of the bottom bun, seen once the layers open. */
export const bottomBunFace = () => turned(slab(0.665, -0.612, -0.66, 0.012, 0.012, 1, 3), 56);

/** How far the patty's skin is from a true circle: it is formed by hand. */
const rough = (a: number, y: number) => 0.014 * Math.sin(5 * a + 1.3) + 0.011 * Math.sin(9 * a + y * 9) + 0.008 * Math.sin(14 * a + 2 - y * 16);
export const patty = () =>
  turned(slab(0.8, -0.395, -0.665, 0.115, 0.115, 3, 6), 84, (v, a, r) => {
    const edge = smoothstep(0.3, 0.75, r);
    const out = rough(a, v.y) * edge;
    v.x += Math.sin(a) * out;
    v.z += Math.cos(a) * out;
    v.y += 0.009 * Math.sin(7 * a + 0.6) * edge;
  });

const CHEESE = { half: 0.85, bend: 0.755, curl: 0.09, y: -0.35, thick: 0.045 };
/** A square slice laid over the round patty: what does not fit bends over the edge and hangs down, furthest at the four corners. */
export const cheese = () => {
  const outline = slab(1, CHEESE.thick / 2, -CHEESE.thick / 2, 0.02, 0.02, 17, 2);
  return turned(outline, 120, (v, a, r) => {
    const s = Math.abs(Math.sin(a - CHEESE_TURN));
    const c = Math.abs(Math.cos(a - CHEESE_TURN));
    const reach = (CHEESE.half / Math.pow(s ** 9 + c ** 9, 1 / 9)) * r; // a square with softened corners
    const over = Math.max(0, reach - CHEESE.bend);
    const quarter = (CHEESE.curl * Math.PI) / 2;
    const phi = Math.min(over / CHEESE.curl, Math.PI / 2);
    const drop = Math.max(0, over - quarter);
    // Along the middle of the slice, then out by half its thickness, square to the slice.
    const radius = Math.min(reach, CHEESE.bend) + Math.sin(phi) * CHEESE.curl + drop * 0.05 + v.y * Math.sin(phi);
    v.set(Math.sin(a) * radius, CHEESE.y - (1 - Math.cos(phi)) * CHEESE.curl - drop + v.y * Math.cos(phi), Math.cos(a) * radius);
  });
};
/** Turned so that one corner hangs a little right of the middle, as in the drawing. */
const CHEESE_TURN = 0.5 - Math.PI / 4;

/** A leaf with a frilled edge. */
export const lettuce = () =>
  turned(slab(0.84, -0.205, -0.255, 0.024, 0.024, 8, 2), 144, (v, a, r) => {
    const edge = smoothstep(0.42, 0.84, r);
    const frill = Math.sin(11 * a + 0.8) * 0.062 + Math.sin(17 * a + 2.1) * 0.024;
    const out = 1 + edge * (0.03 * Math.sin(11 * a + 2.4) + 0.012 * Math.sin(23 * a));
    v.set(v.x * out, v.y + edge * (frill - 0.012), v.z * out);
  });

export const TOMATO = { radius: 0.37, top: 0.045, bottom: -0.045 };
export const tomatoSlice = () => turned(slab(TOMATO.radius, TOMATO.top, TOMATO.bottom, 0.036, 0.036, 1, 4), 44);
export const tomatoFace = () => turned(slab(0.275, TOMATO.top + 0.008, 0, 0.01, 0.01, 1, 2), 40);
/** Where the slices lie: two at the front, as in the drawing, and one behind. Tilted a little, so that they overlap like real slices. */
export const TOMATOES: readonly { position: [number, number, number]; rotation: [number, number, number] }[] = [
  { position: [-0.37, -0.145, 0.27], rotation: [0.03, 0.4, 0.05] },
  { position: [0.37, -0.15, 0.25], rotation: [0.03, 1.9, -0.05] },
  { position: [0.02, -0.14, -0.42], rotation: [-0.05, 3.1, 0.02] },
];

/* ---------- Small repeated things ---------- */

/** The same "random" numbers every time, so the burger looks the same on every visit (and the tests can check it). */
const pick = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A small round bead, stretched into a seed, a spot or a pip by its matrix. */
export const bead = () => turned(Array.from({ length: 7 }, (_, i): Point => {
  const t = (i / 6) * Math.PI;
  return [i === 0 || i === 6 ? 0 : Math.sin(t), Math.cos(t)];
}), 10);

const UP = new Vector3(0, 1, 0);
function placed(at: Vector3, normal: Vector3, spin: number, size: [number, number, number]): Matrix4 {
  const turn = new Quaternion().setFromUnitVectors(UP, normal).multiply(new Quaternion().setFromAxisAngle(UP, spin));
  return new Matrix4().compose(at, turn, new Vector3(...size));
}

/** Sesame seeds, spread evenly over the dome (each a golden angle on from the last), lying flat on it. */
export const SESAME: readonly Matrix4[] = Array.from({ length: 34 }, (_, i) => {
  const a = i * 2.39996 + 0.35 * pick(i);
  const { r, y, nr, ny } = dome(0.13 + 0.5 * Math.sqrt((i + 0.5) / 34));
  return placed(new Vector3(Math.sin(a) * r, y, Math.cos(a) * r), new Vector3(Math.sin(a) * nr, ny, Math.cos(a) * nr), pick(i + 60) * Math.PI, [0.062, 0.02, 0.032]);
});

/** The lighter crumbs on the side of the patty, each lying along its edge and set into its skin. */
export const CRUMBS: readonly Matrix4[] = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * TAU + 0.24 * (pick(i + 7) - 0.5);
  const y = -0.53 + 0.04 * (pick(i + 31) - 0.5) + (i % 2 ? 0.05 : -0.05);
  const r = 0.784 + rough(a, y);
  const along = new Vector3(Math.cos(a), 0, -Math.sin(a));
  const out = new Vector3(Math.sin(a), 0, Math.cos(a));
  return new Matrix4().makeBasis(along, out, new Vector3(0, -1, 0)).scale(new Vector3(0.055 + 0.03 * pick(i), 0.022, 0.024)).setPosition(out.x * r, y, out.z * r);
});

/** Pips on the cut face of one tomato slice. */
export const PIPS: readonly Matrix4[] = Array.from({ length: 7 }, (_, i) => {
  const a = (i / 7) * TAU + 0.2;
  return new Matrix4().compose(new Vector3(Math.sin(a) * 0.17, TOMATO.top + 0.01, Math.cos(a) * 0.17), new Quaternion().setFromEuler(new Euler(0, a, 0)), new Vector3(0.018, 0.012, 0.04));
});

/* ---------- The view, and opening up ---------- */

/**
 * What the canvas shows. It is larger than the drawing (2 x 1.76), so there is room for the layers to come apart. The box in globals.css
 * (`.kb-3d`) has the same proportions around the same middle, which is what makes one unit the same size in the drawing and here.
 */
export const VIEW = { width: 2.4, height: 3.6, distance: 9 };

/**
 * How far each layer (bottom to top) moves when the burger opens fully. The middle stays where it is, so the burger opens in both
 * directions, and the gaps are wide enough to see every layer.
 */
export const OPEN_BY: readonly number[] = [-0.52, -0.33, -0.13, 0.05, 0.26, 0.56];
