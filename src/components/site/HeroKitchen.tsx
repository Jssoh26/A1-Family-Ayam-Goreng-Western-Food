import type { CSSProperties } from "react";
import { MASCOT_SERVING } from "@/lib/mascot-assets";
import { LoopScope } from "./LoopScope";
import { Mascot } from "./Mascot";
import { Parallax } from "./Parallax";

/**
 * The home-page hero picture: the mascot, with a little kitchen at its side. A burger is put together layer by layer as the page
 * arrives, and a pan sizzles on a flame, with a piece of chicken tossed now and then.
 *
 * The food is flat cartoon artwork drawn here as inline SVG (no photographs, no image files, nothing to download), so it is crisp
 * at every size, cannot show up broken, and starts moving with the first paint. It is a drawing, not a picture of a real dish, and
 * it is hidden from assistive technology (the mascot keeps its alt text).
 *
 * Motion is CSS only, transform and opacity only (rules in globals.css, "Hero kitchen"). The burger builds once, on arrival. The
 * flames, steam, chicken toss and the burger's little bounce loop only while the hero is on screen (LoopScope + `motion-loop`), and
 * visitors who prefer reduced motion get the finished burger and the still pan.
 */
const OUT = "#1d1a16";
const idx = (i: number) => ({ "--i": i }) as CSSProperties;

/** A burger that builds itself from the bottom bun up. Layers are listed bottom to top; each drops in a moment after the one below. */
export function BurgerBuilder({ className = "" }: { className?: string }) {
  const line = { stroke: OUT, strokeWidth: 4, strokeLinejoin: "round" } as const;
  return (
    <svg viewBox="0 0 200 176" className={`kb ${className}`} aria-hidden="true" focusable="false">
      <g className="kb-whole motion-loop">
        {/* bottom bun */}
        <g className="kb-layer" style={idx(0)}>
          <path d="M27 150H173Q177 171 151 171H49Q23 171 27 150Z" fill="#e8a23a" {...line} />
          <path d="M44 163Q70 167 96 165" fill="none" stroke="#f6c978" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        {/* patty */}
        <g className="kb-layer" style={idx(1)}>
          <path d="M19 133Q19 127 27 127H173Q181 127 181 133V145Q181 155 171 155H29Q19 155 19 145Z" fill="#8f4a25" {...line} />
          <g fill="#b56a33">
            <ellipse cx="46" cy="139" rx="7" ry="2.6" />
            <ellipse cx="88" cy="146" rx="8" ry="2.6" />
            <ellipse cx="124" cy="138" rx="7" ry="2.6" />
            <ellipse cx="156" cy="146" rx="6" ry="2.4" />
          </g>
        </g>
        {/* cheese, hanging over the edge */}
        <g className="kb-layer" style={idx(2)}>
          <path d="M17 119H183L177 131H152L140 152L128 131H23Z" fill="#ffcc33" {...line} />
          <path d="M28 124H68" fill="none" stroke="#fff0a6" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        {/* lettuce */}
        <g className="kb-layer" style={idx(3)}>
          <path
            d="M13 112C16 100 27 98 33 107C37 98 49 97 54 106C59 97 71 96 76 105C82 96 93 96 98 105C104 96 116 96 121 105C127 96 139 97 144 106C150 98 162 99 167 107C173 99 184 101 187 112Q188 124 176 125H24Q12 124 13 112Z"
            fill="#5fbf47"
            {...line}
          />
          <path d="M28 114Q40 108 52 114T76 114T100 114T124 114T148 114T172 114" fill="none" stroke="#97dc78" strokeWidth="3" strokeLinecap="round" />
        </g>
        {/* tomato */}
        <g className="kb-layer" style={idx(4)}>
          <ellipse cx="64" cy="103" rx="30" ry="8.5" fill="#e8473a" {...line} />
          <ellipse cx="136" cy="103" rx="30" ry="8.5" fill="#e8473a" {...line} />
          <ellipse cx="64" cy="103" rx="18" ry="3.6" fill="#f4705f" />
          <ellipse cx="136" cy="103" rx="18" ry="3.6" fill="#f4705f" />
        </g>
        {/* top bun with sesame */}
        <g className="kb-layer" style={idx(5)}>
          <path d="M21 90C21 46 55 22 100 22C145 22 179 46 179 90Q179 98 171 98H29Q21 98 21 90Z" fill="#eea74a" {...line} />
          <path d="M40 72Q47 48 79 36" fill="none" stroke="#ffd98f" strokeWidth="6" strokeLinecap="round" />
          <g fill="#fff2cd">
            <ellipse cx="76" cy="55" rx="6" ry="3" transform="rotate(-28 76 55)" />
            <ellipse cx="103" cy="43" rx="6" ry="3" transform="rotate(8 103 43)" />
            <ellipse cx="130" cy="53" rx="6" ry="3" transform="rotate(30 130 53)" />
            <ellipse cx="152" cy="70" rx="6" ry="3" transform="rotate(52 152 70)" />
            <ellipse cx="97" cy="70" rx="6" ry="3" transform="rotate(-12 97 70)" />
            <ellipse cx="60" cy="80" rx="5.5" ry="2.8" transform="rotate(-40 60 80)" />
            <ellipse cx="124" cy="78" rx="6" ry="3" transform="rotate(18 124 78)" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** One piece of fried chicken (a drumstick), drawn around its own centre so it can be spun about it. */
function Drumstick({ scale = 1, rotate = 0 }: { scale?: number; rotate?: number }) {
  return (
    <g transform={`rotate(${rotate}) scale(${scale})`}>
      <path d="M18 -16L40 -36" stroke={OUT} strokeWidth="14" strokeLinecap="round" />
      <path d="M18 -16L40 -36" stroke="#f7edd6" strokeWidth="7" strokeLinecap="round" />
      <circle cx="44" cy="-41" r="6.5" fill="#f7edd6" stroke={OUT} strokeWidth="3.5" />
      <circle cx="36" cy="-45" r="6" fill="#f7edd6" stroke={OUT} strokeWidth="3.5" />
      <path d="M-8 16C-32 14-38-14-19-27C-1-39 28-32 28-8C28 8 10 18-8 16Z" fill="#dd8d2c" stroke={OUT} strokeWidth="4" strokeLinejoin="round" />
      <path d="M-17-14Q-4-27 14-21" fill="none" stroke="#f6bd5c" strokeWidth="5" strokeLinecap="round" />
      <g fill="#b4621a">
        <circle cx="-4" cy="4" r="2.2" />
        <circle cx="9" cy="-1" r="1.8" />
        <circle cx="-15" cy="-2" r="1.6" />
        <circle cx="4" cy="10" r="1.6" />
      </g>
    </g>
  );
}

/** A pan of chicken on a gas flame: flames flicker, steam rises, and one piece is tossed every few seconds. */
export function SizzlePan({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 270 214" className={`kp ${className}`} aria-hidden="true" focusable="false">
      {/* steam */}
      {[[90, 78], [126, 72], [162, 78]].map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path className="kp-steam motion-loop" style={idx(i)} d="M0 0C-8-8 8-17 0-26C-8-35 8-44 0-52" fill="none" stroke="#fbf1dc" strokeWidth="5" strokeLinecap="round" />
        </g>
      ))}
      {/* flames */}
      {[[86, 0.9], [112, 1.1], [138, 1], [164, 0.85]].map(([x, s], i) => (
        <g key={x} transform={`translate(${x} 196) scale(${s})`}>
          <g className="kp-flame motion-loop" style={idx(i)}>
            <path d="M0 0C-10-4-11-16-3-27C-1-21 2-19 4-22C11-14 10-4 0 0Z" fill="#ff8a1d" stroke={OUT} strokeWidth="3" strokeLinejoin="round" />
            <path d="M0-2C-5-5-5-11-1-16C3-12 5-8 0-2Z" fill="#ffd23f" />
          </g>
        </g>
      ))}
      <rect x="66" y="193" width="118" height="12" rx="6" fill="#565b63" stroke={OUT} strokeWidth="3.5" />
      {/* the pan */}
      <g className="kp-pan motion-loop">
        <path d="M204 104L262 92Q268 91 268 97V103Q268 108 262 109L206 122Z" fill="#a8672c" stroke={OUT} strokeWidth="4" strokeLinejoin="round" />
        <path d="M216 110L258 100" fill="none" stroke="#d08a46" strokeWidth="3" strokeLinecap="round" />
        <path d="M42 108L54 154Q58 168 76 168H174Q192 168 196 154L208 108Z" fill="#7b8088" stroke={OUT} strokeWidth="4" strokeLinejoin="round" />
        <path d="M60 150Q64 160 78 161" fill="none" stroke="#aab0b8" strokeWidth="3.5" strokeLinecap="round" />
        <ellipse cx="125" cy="108" rx="83" ry="15" fill="#2a2d32" stroke="#b9bfc6" strokeWidth="5" />
        <g transform="translate(98 100)"><Drumstick scale={0.95} rotate={-12} /></g>
        <g transform="translate(150 98)"><g className="kp-toss motion-loop"><Drumstick scale={1} rotate={10} /></g></g>
      </g>
    </svg>
  );
}

/** The hero picture: mascot on the right of the kitchen. Fixed proportions, so the space is reserved before anything loads. */
export function HeroStage({ alt }: { alt: string }) {
  return (
    <Parallax speed={-0.08} max={40} className="hero-stage-box relative mx-auto">
      <LoopScope className="hero-stage">
        <div className="pointer-events-none" aria-hidden="true">
          <div className="hero-disc" />
          <div className="kitchen-burger"><BurgerBuilder /></div>
          <div className="kitchen-pan"><SizzlePan /></div>
        </div>
        <div className="hero-mascot">
          <Mascot
            src={MASCOT_SERVING.src} alt={alt} width={MASCOT_SERVING.width} height={MASCOT_SERVING.height} priority
            sizes="(min-width: 768px) 420px, 280px" imageClassName="block h-auto w-full" amplitude="sm" helloDelay={1150}
          />
        </div>
      </LoopScope>
    </Parallax>
  );
}
