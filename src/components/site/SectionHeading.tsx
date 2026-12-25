import { sIndex } from "@/lib/motion";
import { cx } from "../ui/styles";
import { Reveal } from "./Reveal";
import { WholeWords } from "./Sentences";

/**
 * Eyebrow + heading + intro. The three parts arrive one after another as the block scrolls into view (whole blocks,
 * never split into words or letters, so every script wraps and reads normally).
 * Use `as="h1"` when it is the page's main heading: one size larger, and never hidden for a reveal, so it paints at once.
 */
export function SectionHeading({ eyebrow, title, children, align = "left", id, as: Tag = "h2" }: { eyebrow?: string; title: string; children?: React.ReactNode; align?: "left" | "center"; id?: string; as?: "h1" | "h2" }) {
  const box = align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl";
  const body = (
    <>
      {eyebrow && <p data-s style={sIndex(0)} className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-chili-deep">{eyebrow}</p>}
      <Tag id={id} data-s style={sIndex(1)} className={cx("font-display font-bold tracking-tight text-balance text-charcoal", Tag === "h1" ? "text-4xl leading-[1.1] sm:text-5xl" : "text-3xl leading-tight sm:text-4xl")}><WholeWords text={title} /></Tag>
      {children && <div data-s style={sIndex(2)} className="mt-3 text-base leading-relaxed text-pretty text-muted sm:text-lg">{children}</div>}
    </>
  );
  return Tag === "h1" ? <div className={box}>{body}</div> : <Reveal variant="stagger" className={box}>{body}</Reveal>;
}
