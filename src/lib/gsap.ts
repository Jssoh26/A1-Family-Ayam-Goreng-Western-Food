/**
 * GSAP, set up once for the whole site. Import it from here, never from "gsap" directly.
 *
 * It is used for one kind of thing only: movement that must be able to change its mind half way (following the pointer, turning the 3D
 * burger). Entrances and hover effects stay in the stylesheet, and scroll-linked movement stays with scroll-engine.ts, so nothing on the
 * page is ever moved by two systems at once. It is always loaded after the page, together with the effect that needs it.
 */
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);
// GSAP's clock looks for work every `autoSleep` frames and stops when there is none. The default (120) would keep the page busy for up
// to two seconds after the last movement; a page at rest should ask for no frames at all.
gsap.config({ autoSleep: 12 });

export { gsap, useGSAP };
