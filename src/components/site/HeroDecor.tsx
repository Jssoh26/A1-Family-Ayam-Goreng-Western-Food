import { Parallax } from "./Parallax";

/**
 * Small decorative shapes drifting around the hero mascot at different parallax speeds: two sparkles, a chilli and a curry-style leaf.
 * Plain flat vector shapes in the brand colours: they are ornaments, not pictures of the food. They sit behind the text and the
 * mascot, ignore the pointer and are hidden from assistive technology. Parallax is off on phones, tablets-in-touch mode and for
 * reduced motion (see Parallax.tsx), and the twinkling only runs while the hero is on screen (LoopScope + `motion-loop`).
 */
const place = "pointer-events-none absolute";

export function Sparkle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 0C12.9 6.4 17.6 11.1 24 12C17.6 12.9 12.9 17.6 12 24C11.1 17.6 6.4 12.9 0 12C6.4 11.1 11.1 6.4 12 0Z" />
    </svg>
  );
}

export function Chilli({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M10 10C22 7 36 16 36 35C30 31 26 28 21 26C14 23 6 19 6 13C6 11.5 7.5 10.4 10 10Z" fill="#d8452b" />
      <path d="M13.5 13C20.5 13 27 18 31 27" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9.5 10.5C8 7.5 9 4.8 12 3.2" fill="none" stroke="#2f8f3a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Leaf({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M3 29C3 13 13 3 29 3C29 19 19 29 3 29Z" fill="#2f8f3a" />
      <path d="M3 29L22 10" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function HeroDecor() {
  return (
    <>
      <Parallax speed={0.2} max={36} className={`${place} right-[5%] top-[14%]`}>
        <Sparkle className="twinkle motion-loop size-8 text-yolk" />
      </Parallax>
      <Parallax speed={0.12} max={30} className={`${place} right-[30%] top-[8%] hidden md:block`}>
        <Sparkle className="twinkle motion-loop size-5 text-cream" />
      </Parallax>
      <Parallax speed={-0.14} max={34} className={`${place} bottom-[22%] right-[4%] rotate-[18deg]`}>
        <Chilli className="size-10 opacity-90 sm:size-12" />
      </Parallax>
      <Parallax speed={-0.1} max={30} className={`${place} right-[47%] top-[13%] -rotate-[20deg] hidden md:block`}>
        <Leaf className="size-9 opacity-80" />
      </Parallax>
    </>
  );
}
