import { readFileSync } from "node:fs";
import path from "node:path";
import { Matrix4, Vector3, type BufferGeometry } from "three";
import { describe, expect, it, vi } from "vitest";
import * as shapes from "@/components/site/burger3d/geometry";
import { LINE, PAINT } from "@/components/site/burger3d/toon";
import { check } from "@/lib/webgl";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const kitchen = read("src/components/site/HeroKitchen.tsx");
const drawing = kitchen.slice(kitchen.indexOf("export function BurgerBuilder"), kitchen.indexOf("function Drumstick"));
const css = read("src/app/globals.css");

const SOLIDS = {
  bottomBun: shapes.bottomBun, bottomBunFace: shapes.bottomBunFace, patty: shapes.patty, cheese: shapes.cheese, lettuce: shapes.lettuce,
  tomatoSlice: shapes.tomatoSlice, tomatoFace: shapes.tomatoFace, topBun: shapes.topBun, bead: shapes.bead,
} satisfies Record<string, () => BufferGeometry>;

const corners = (g: BufferGeometry) => Array.from({ length: g.getAttribute("position").count }, (_, i) => new Vector3().fromBufferAttribute(g.getAttribute("position"), i));
const box = (g: BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };

describe("the 3D burger is the drawing, in depth", () => {
  it("uses the drawing's own colours, layer by layer, so the hand-over cannot be seen", () => {
    const layer = (n: number) => drawing.split('className="kb-layer"')[n + 1];
    const same = [[0, PAINT.bottomBun], [1, PAINT.patty], [2, PAINT.cheese], [3, PAINT.lettuce], [4, PAINT.tomato], [5, PAINT.topBun]] as const;
    for (const [n, paint] of same) expect(layer(n), `layer ${n}`).toContain(`fill="${paint.base}"`);
    for (const [n, highlight] of [[0, PAINT.bottomBun.light], [1, PAINT.pattyCrumb.base], [2, PAINT.cheese.light], [3, PAINT.lettuce.light], [4, PAINT.tomato.light], [5, PAINT.topBun.light], [5, PAINT.sesame.base]] as const) {
      expect(layer(n), `highlight of layer ${n}`).toContain(`"${highlight}"`);
    }
    expect(kitchen).toContain(`const OUT = "${LINE}";`);
  });

  it("has the drawing's outer measurements: 1 unit is 100 of the drawing's", () => {
    const top = box(SOLIDS.topBun());
    expect(top.max.y).toBeCloseTo((88 - 22) / 100, 2);
    expect(top.min.y).toBeCloseTo((88 - 98) / 100, 2);
    expect(top.max.x).toBeCloseTo((179 - 100) / 100, 2);
    const foot = box(SOLIDS.bottomBun());
    expect(foot.min.y).toBeCloseTo((88 - 171) / 100, 2);
    expect(foot.max.x).toBeCloseTo((173 - 100) / 100, 2);
  });

  it("shows it at the drawing's size: the canvas box in the stylesheet matches the view of the camera", () => {
    const rule = css.match(/\.kb-3d \{([^}]*)\}/)![1];
    const { width, height } = shapes.VIEW;
    expect(rule).toContain(`aspect-ratio: ${width} / ${height}`);
    expect(rule).toContain(`width: ${(width / 2) * 100}%`); // the drawing is 2 units wide
    expect(rule).toContain(`left: ${Math.round((1 - width / 2) * 50)}%`); // as much too wide on the left as on the right
    expect(rule).toMatch(/top: 50%;[^}]*translateY\(-50%\)/);
  });
});

describe("the shapes", () => {
  it.each(Object.entries(SOLIDS))("%s is a closed skin with its outside facing out", (_name, make) => {
    const g = make();
    const at = corners(g);
    const index = [...g.index!.array];
    const edges = new Map<string, number>();
    let volume = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      volume += at[a].dot(at[b].clone().cross(at[c])) / 6;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.set(`${p}>${q}`, (edges.get(`${p}>${q}`) ?? 0) + 1);
    }
    expect(volume, "inside out would be negative").toBeGreaterThan(0);
    // Every edge is used once in each direction: no holes and no seams, which would show as gaps in the outline.
    const open = [...edges].filter(([edge, n]) => n !== 1 || edges.get(edge.split(">").reverse().join(">")) !== 1);
    expect(open).toEqual([]);
    for (const attribute of ["position", "normal"] as const) expect([...g.getAttribute(attribute).array].every(Number.isFinite)).toBe(true);
  });

  it("is light enough for a phone: under 80,000 triangles with the outlines", () => {
    const n = (g: BufferGeometry) => g.index!.count / 3;
    const slices = shapes.TOMATOES.length;
    const outlined = n(SOLIDS.bottomBun()) + n(SOLIDS.patty()) + n(SOLIDS.cheese()) + n(SOLIDS.lettuce()) + n(SOLIDS.topBun()) + slices * n(SOLIDS.tomatoSlice());
    const plain = n(SOLIDS.bottomBunFace()) + slices * n(SOLIDS.tomatoFace()) + n(SOLIDS.bead()) * (shapes.SESAME.length + shapes.CRUMBS.length + slices * shapes.PIPS.length);
    expect(outlined * 2 + plain).toBeLessThan(80_000);
  });

  it("puts every seed on the bun and every crumb on the patty", () => {
    const place = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);
    for (const seed of shapes.SESAME) {
      const p = place(seed);
      expect(p.y).toBeGreaterThan(0.2); // on the dome, not on its foot
      expect(Math.hypot(p.x, p.z)).toBeLessThan(0.8);
    }
    for (const crumb of shapes.CRUMBS) expect(Math.abs(Math.hypot(place(crumb).x, place(crumb).z) - 0.79)).toBeLessThan(0.05);
  });

  it("opens in order, and stays inside the picture when it is fully open and tilted", () => {
    const { OPEN_BY, VIEW } = shapes;
    expect(OPEN_BY).toHaveLength(6);
    for (let i = 1; i < 6; i++) expect(OPEN_BY[i]).toBeGreaterThan(OPEN_BY[i - 1]);
    // The corner of the picture is seen from `distance` away: what is nearer to us looks larger.
    const tilt = 0.24 + 0.2;
    const fits = (g: BufferGeometry, lift: number) => corners(g).every((p) => {
      const reach = Math.hypot(p.x, p.z); // it may be turned any way
      const near = reach * Math.cos(tilt) + Math.abs(p.y + lift) * Math.sin(tilt);
      const zoom = VIEW.distance / (VIEW.distance - near);
      return reach * zoom < VIEW.width / 2 && (Math.abs(p.y + lift) * Math.cos(tilt) + reach * Math.sin(tilt)) * zoom < VIEW.height / 2;
    });
    expect(fits(SOLIDS.topBun(), OPEN_BY[5])).toBe(true);
    expect(fits(SOLIDS.bottomBun(), OPEN_BY[0])).toBe(true);
    expect(fits(SOLIDS.cheese(), OPEN_BY[2])).toBe(true);
    expect(fits(SOLIDS.lettuce(), OPEN_BY[3])).toBe(true);
  });
});

describe("is a 3D scene a good idea on this device?", () => {
  const nav = (hints: object = {}) => ({ ...hints }) as Navigator;
  const canvas = (gl: unknown) => vi.fn(() => ({ getContext: () => gl }) as unknown as HTMLCanvasElement);
  const lose = vi.fn();
  const good = { getExtension: () => ({ loseContext: lose }) };

  it("yes with a graphics chip, and the test context is given back", () => {
    expect(check(nav({ deviceMemory: 8 }), canvas(good))).toBe(true);
    expect(check(nav(), canvas(good))).toBe(true); // browsers that do not say how much memory there is
    expect(lose).toHaveBeenCalledTimes(2);
  });

  it("no when the visitor saves data or the phone is very small, without even trying", () => {
    for (const hints of [{ connection: { saveData: true } }, { deviceMemory: 2 }, { deviceMemory: 0.5 }]) {
      const c = canvas(good);
      expect(check(nav(hints), c)).toBe(false);
      expect(c).not.toHaveBeenCalled();
    }
  });

  it("no without WebGL 2, and an error means no", () => {
    expect(check(nav(), canvas(null))).toBe(false);
    expect(check(nav(), () => { throw new Error("blocked"); })).toBe(false);
  });
});
