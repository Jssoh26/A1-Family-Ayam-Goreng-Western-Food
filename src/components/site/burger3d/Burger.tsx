"use client";
import { useEffect, useMemo, type ReactNode, type Ref } from "react";
import { Outlines } from "@react-three/drei/core/Outlines";
import { InstancedMesh, type BufferGeometry, type Group, type Material, type Matrix4 } from "three";
import {
  bead, bottomBun, bottomBunFace, cheese, CRUMBS, lettuce, patty, PIPS, SESAME, tomatoFace, tomatoSlice, TOMATOES, topBun,
} from "./geometry";
import { LINE, PAINT, toon } from "./toon";

/** The drawing's line is 4 of its units wide, which is 0.04 here. */
const LINE_WIDTH = 0.036;

function Solid({ shape, paint, children, line = LINE_WIDTH }: { shape: BufferGeometry; paint: Material; children?: ReactNode; line?: number }) {
  return (
    <mesh geometry={shape} material={paint}>
      {/* angle 0: our shapes have shared, smooth normals already, so the outline can use them as they are */}
      {line > 0 && <Outlines color={LINE} thickness={line} screenspace angle={0} toneMapped={false} />}
      {children}
    </mesh>
  );
}

/** Many copies of one small shape, drawn in a single go. */
function Scatter({ shape, paint, at }: { shape: BufferGeometry; paint: Material; at: readonly Matrix4[] }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(shape, paint, at.length);
    at.forEach((matrix, i) => m.setMatrixAt(i, matrix));
    m.frustumCulled = false; // it is always where the burger is
    return m;
  }, [shape, paint, at]);
  useEffect(() => () => { mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}

const SHAPES = { bottomBun, bottomBunFace, patty, cheese, lettuce, tomatoSlice, tomatoFace, topBun, bead };
export type Shapes = Record<keyof typeof SHAPES, BufferGeometry>;

/** Builds the shapes one at a time, letting the browser do something else in between, so that the page never stops responding. */
export async function buildShapes(): Promise<Shapes> {
  const built: Partial<Shapes> = {};
  for (const name of Object.keys(SHAPES) as (keyof Shapes)[]) {
    await new Promise((next) => setTimeout(next, 0));
    built[name] = SHAPES[name]();
  }
  return built as Shapes;
}

const buildPaints = () => ({
  bottomBun: toon(PAINT.bottomBun, 0.1, 0.9), crumb: toon(PAINT.crumb), patty: toon(PAINT.patty, 0.16, 0.9), pattyCrumb: toon(PAINT.pattyCrumb, 0.1),
  cheese: toon(PAINT.cheese, 0.16, 0.97), lettuce: toon(PAINT.lettuce, 0.22, 0.86), tomato: toon(PAINT.tomato, 0.14, 0.95), tomatoFace: toon(PAINT.tomatoFace),
  pip: toon(PAINT.pip), topBun: toon(PAINT.topBun, 0.14, 0.945), sesame: toon(PAINT.sesame, 0.05, 0.97),
});

/** The six layers, bottom to top. `layers` receives one group per layer, so the scene can move them apart. */
export function Burger({ shapes: s, layers }: { shapes: Shapes; layers?: (index: number) => Ref<Group> }) {
  const p = useMemo(() => buildPaints(), []);
  useEffect(() => () => {
    for (const shape of Object.values(s)) shape.dispose();
    for (const paint of Object.values(p)) paint.dispose();
  }, [s, p]);
  return (
    <>
      <group ref={layers?.(0)}>
        <Solid shape={s.bottomBun} paint={p.bottomBun} />
        <Solid shape={s.bottomBunFace} paint={p.crumb} line={0} />
      </group>
      <group ref={layers?.(1)}>
        <Solid shape={s.patty} paint={p.patty} />
        <Scatter shape={s.bead} paint={p.pattyCrumb} at={CRUMBS} />
      </group>
      <group ref={layers?.(2)}><Solid shape={s.cheese} paint={p.cheese} /></group>
      <group ref={layers?.(3)}><Solid shape={s.lettuce} paint={p.lettuce} /></group>
      <group ref={layers?.(4)}>
        {TOMATOES.map((t, i) => (
          <group key={i} position={t.position} rotation={t.rotation}>
            <Solid shape={s.tomatoSlice} paint={p.tomato} />
            <Solid shape={s.tomatoFace} paint={p.tomatoFace} line={0} />
            <Scatter shape={s.bead} paint={p.pip} at={PIPS} />
          </group>
        ))}
      </group>
      <group ref={layers?.(5)}>
        <Solid shape={s.topBun} paint={p.topBun} />
        <Scatter shape={s.bead} paint={p.sesame} at={SESAME} />
      </group>
    </>
  );
}
