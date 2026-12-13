import { Reveal } from "./Reveal";

/** Eyebrow + heading + intro. Use `as="h1"` when it is the page's main heading (an h1 is never hidden for a reveal, so it paints at once). */
export function SectionHeading({ eyebrow, title, children, align = "left", id, as: Tag = "h2" }: { eyebrow?: string; title: string; children?: React.ReactNode; align?: "left" | "center"; id?: string; as?: "h1" | "h2" }) {
  const box = align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl";
  const body = (
    <>
      {eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-chili">{eyebrow}</p>}
      <Tag id={id} className="font-display text-3xl font-bold leading-tight tracking-tight text-charcoal sm:text-4xl">{title}</Tag>
      {children && <div className="mt-3 text-base leading-relaxed text-muted sm:text-lg">{children}</div>}
    </>
  );
  return Tag === "h1" ? <div className={box}>{body}</div> : <Reveal className={box}>{body}</Reveal>;
}
