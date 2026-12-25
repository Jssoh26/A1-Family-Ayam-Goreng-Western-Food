/**
 * The paint for the 3D burger: three flat colours per material (light, base, shade) with crisp edges between them, like the drawings
 * around it. The light comes from the upper left of the picture and stays there while the burger turns.
 *
 * A few lines of shader instead of three.js lights: the colours come out exactly as written here, and there is less for a phone to do.
 */
import { Color, ShaderMaterial, Vector2, Vector3 } from "three";

/** The drawing's line colour. */
export const LINE = "#1d1a16";

export interface Paint { base: string; light: string; shade: string }
/** `base` is the colour of the drawing in HeroKitchen.tsx and `light` its highlight (tests/unit/burger3d.test.ts keeps them the same). */
export const PAINT = {
  bottomBun: { base: "#e8a23a", light: "#f6c978", shade: "#c67a26" },
  crumb: { base: "#fbe3b2", light: "#fff1cf", shade: "#eccb8c" },
  patty: { base: "#8f4a25", light: "#a85d33", shade: "#6b3318" },
  pattyCrumb: { base: "#b56a33", light: "#c57a40", shade: "#8f4f24" },
  cheese: { base: "#ffcc33", light: "#fff0a6", shade: "#f0a81c" },
  lettuce: { base: "#5fbf47", light: "#97dc78", shade: "#3d9632" },
  tomato: { base: "#e8473a", light: "#f4705f", shade: "#bf2d28" },
  tomatoFace: { base: "#f4705f", light: "#f98d7d", shade: "#e05546" },
  pip: { base: "#ffe0a3", light: "#fff0cb", shade: "#f3c778" },
  topBun: { base: "#eea74a", light: "#ffd98f", shade: "#cf7f2e" },
  sesame: { base: "#fff2cd", light: "#fffaf0", shade: "#f0d59b" },
} satisfies Record<string, Paint>;

const LIGHT = new Vector3(-0.5, 0.78, 0.52).normalize();

const vertexShader = /* glsl */ `
varying vec3 vN;
void main() {
  vec3 n = normal;
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    mat3 m = mat3(instanceMatrix);
    n = m * (n / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
    p = instanceMatrix * p;
  #endif
  vN = normalMatrix * n;
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 base;
uniform vec3 light;
uniform vec3 shade;
uniform vec3 lamp;
uniform vec2 steps;
varying vec3 vN;
void main() {
  float d = dot(normalize(vN), lamp);
  float w = max(fwidth(d), 0.0001);
  vec3 c = mix(shade, base, smoothstep(steps.x - w, steps.x + w, d));
  c = mix(c, light, smoothstep(steps.y - w, steps.y + w, d));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** `shadeBelow` and `lightAbove` say how squarely a face must meet the light to leave the shade, and to catch the highlight. */
export function toon(paint: Paint, shadeBelow = 0.12, lightAbove = 0.93): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      base: { value: new Color(paint.base) },
      light: { value: new Color(paint.light) },
      shade: { value: new Color(paint.shade) },
      lamp: { value: LIGHT },
      steps: { value: new Vector2(shadeBelow, lightAbove) },
    },
  });
}
