/**
 * The mascot pictures that have a transparent background (not the round badge, which is its own file), with their real pixel size so a
 * page can reserve the space before the picture loads.
 *
 * Built by `scripts/build-mascot.mjs` from the supplied sticker sheet kept in `assets/source/mascot/`, and checked against the files on
 * disk by `tests/unit/mascot-assets.test.ts` (size, real transparency, and the white tummy circle with the green "A1").
 */
export const MASCOT_SERVING = {
  /** Waving, holding a tray with a burger and fries. */
  src: "/brand/mascot/a1-family-mascot-serving.webp",
  width: 910,
  height: 1000,
} as const;
