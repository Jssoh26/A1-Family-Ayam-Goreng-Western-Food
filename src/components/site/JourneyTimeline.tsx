"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
import type { TimelineEntry } from "@/lib/public-data";
import { ExternalIcon } from "./Icons";
import { Reveal } from "./Reveal";

/**
 * Photo-led, scroll-driven timeline: a vertical line fills as the reader scrolls
 * and each milestone's marker lights up as it is passed. Work happens in one
 * rAF-batched scroll handler that only runs while the list is on screen, and only
 * touches transform and a data attribute. With prefers-reduced-motion (or
 * without JavaScript) the line is simply shown full.
 */
export interface TimelineLabels { today: string; photoCredit: string; sourceLink: string; link: string; newTab: string }

export function JourneyTimeline({ entries, tone = "light", labels }: { entries: TimelineEntry[]; tone?: "light" | "dark"; labels: TimelineLabels }) {
  const listRef = useRef<HTMLOListElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current, fill = fillRef.current;
    if (!list || !fill) return;
    const items = Array.from(list.querySelectorAll<HTMLElement>("[data-milestone]"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      items.forEach((el) => el.setAttribute("data-passed", ""));
      return;
    }
    let frame = 0, active = false;
    const update = () => {
      frame = 0;
      const mark = window.innerHeight * 0.6;
      const r = list.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (mark - r.top) / Math.max(1, r.height)));
      fill.style.transform = `scaleY(${p.toFixed(4)})`;
      for (const el of items) el.toggleAttribute("data-passed", el.getBoundingClientRect().top + 12 < mark);
    };
    const onScroll = () => { if (active && !frame) frame = requestAnimationFrame(update); };
    const io = new IntersectionObserver(([e]) => { active = e.isIntersecting; if (active) onScroll(); }, { rootMargin: "200px 0px" });
    io.observe(list);
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [entries.length]);

  const dark = tone === "dark";
  return (
    <ol ref={listRef} className="relative">
      {/* Track + fill. Left on small screens, centred from md. */}
      <div aria-hidden className={`absolute bottom-2 left-[1.05rem] top-2 w-1 -translate-x-1/2 overflow-hidden rounded-full md:left-1/2 ${dark ? "bg-white/10" : "bg-charcoal/10"}`}>
        <div ref={fillRef} className="h-full w-full origin-top rounded-full bg-gradient-to-b from-yolk to-yolk-deep" />
      </div>

      {entries.map((t, i) => {
        const right = i % 2 === 1; // md+: alternate which side the photo sits on
        // "Today" is stored in English by admins; show it in the page's language.
        const label = t.dateLabel === "Today" ? labels.today : (t.dateLabel ?? String(t.year));
        return (
          <li key={t.id} data-milestone className="group/ms relative pb-14 pl-12 last:pb-0 md:grid md:grid-cols-2 md:gap-16 md:pl-0">
            {/* Marker */}
            <span aria-hidden className={`absolute left-[1.05rem] top-1.5 z-10 flex size-5 -translate-x-1/2 items-center justify-center rounded-full ring-4 transition-[background-color,transform] duration-500 md:left-1/2
              ${dark ? "bg-charcoal ring-charcoal" : "bg-cream ring-cream"} group-data-[passed]/ms:scale-110`}>
              <span className={`size-3 rounded-full border-2 border-yolk transition-colors duration-500 group-data-[passed]/ms:bg-yolk`} />
            </span>

            {/* Photo side (or a large year when there is no photo) */}
            <Reveal variant={right ? "right" : "left"} className={`mb-5 md:mb-0 ${right ? "md:order-2" : "md:text-right"}`}>
              {t.image ? (
                <figure>
                  <div className="overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-lift)] ring-1 ring-black/5">
                    <Image src={t.image.path} alt={t.image.alt} width={720} height={480} sizes="(min-width: 768px) 480px, 100vw"
                      className="aspect-[3/2] w-full object-cover transition-transform duration-700 group-data-[passed]/ms:scale-[1.02]" />
                  </div>
                  {(t.image.caption || t.image.credit) && (
                    <figcaption className={`mt-2 text-xs ${dark ? "text-cream/60" : "text-muted"}`}>
                      {t.image.caption}{t.image.caption && t.image.credit ? " · " : ""}{t.image.credit && <>{labels.photoCredit.replace("{credit}", t.image.credit)}</>}
                    </figcaption>
                  )}
                </figure>
              ) : (
                <p aria-hidden className={`hidden font-display text-7xl font-bold leading-none tracking-tight md:block lg:text-8xl ${dark ? "text-white/10 group-data-[passed]/ms:text-yolk/70" : "text-gold/40 group-data-[passed]/ms:text-gold"} transition-colors duration-700`}>
                  {t.dateLabel === "Today" ? labels.today : t.year}
                </p>
              )}
            </Reveal>

            {/* Text side */}
            <Reveal variant={right ? "left" : "right"} delay={80} className={right ? "md:order-1 md:text-right" : ""}>
              <p className={`text-sm font-bold uppercase tracking-[0.18em] ${dark ? "text-yolk" : "text-gold"}`}>{label}</p>
              <h3 className={`mt-1 font-display text-2xl font-bold sm:text-3xl ${dark ? "text-cream" : "text-charcoal"}`}>{t.title}</h3>
              <p className={`mt-3 leading-relaxed ${dark ? "text-cream/75" : "text-ink/85"}`}>{t.body}</p>
              {t.sourceUrl && (
                <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer"
                  className={`mt-3 inline-flex items-center gap-1 text-sm font-semibold hover:underline ${dark ? "text-yolk" : "text-leaf-deep"}`}>
                  {labels.sourceLink.replace("{label}", t.sourceLabel ?? labels.link)} <ExternalIcon /><span className="sr-only"> {labels.newTab}</span>
                </a>
              )}
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}
