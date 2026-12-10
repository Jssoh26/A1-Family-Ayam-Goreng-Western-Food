export function SectionHeading({ eyebrow, title, children, align = "left", id }: { eyebrow?: string; title: string; children?: React.ReactNode; align?: "left" | "center"; id?: string }) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-chili">{eyebrow}</p>}
      <h2 id={id} className="font-display text-3xl font-bold leading-tight tracking-tight text-charcoal sm:text-4xl">{title}</h2>
      {children && <div className="mt-3 text-base leading-relaxed text-muted sm:text-lg">{children}</div>}
    </div>
  );
}
