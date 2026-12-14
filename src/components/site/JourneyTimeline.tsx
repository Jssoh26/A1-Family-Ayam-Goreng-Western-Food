"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { activeMilestone, milestoneState, railProgress, scrollTargetFor, segmentFill } from "@/lib/journey-scroll";
import { sIndex } from "@/lib/motion";
import type { TimelineEntry } from "@/lib/public-data";
import { ExternalIcon } from "./Icons";
import { Reveal } from "./Reveal";
import { requestScrollUpdate, subscribeScroll } from "./scroll-engine";

/**
 * Our Journey: a scroll-driven timeline for the milestones an admin has published (2000 / 2012 / 2019 / Today today;
 * the count is not fixed). It never takes over scrolling: the page scrolls natively and this only watches it.
 *
 * What "active" means: the last milestone whose marker has reached a reading line, a little above the middle of the
 * space below the sticky header. It is computed from the real scroll position on every scroll frame (see src/lib/journey-scroll.ts,
 * which is unit-tested), so it is right when scrolling fast, slowly, backwards, after a resize and after a jump to a hash.
 * No timers decide anything.
 *
 * Layouts (all use the same markup; every milestone's text is in the page, in order, in all of them):
 *  - below `wide`: a small sticky pill of years on top and a vertical timeline whose line fills as you read;
 *  - `wide` (>= 1024px wide and >= 620px tall): the years become a rail beside a sticky "stage" (decorative) that changes
 *    with the milestone while the text scrolls past on the right.
 * Measuring is cached (positions are recomputed only when the layout changes: resize, fonts, images, language) so a scroll
 * frame costs one layout read. Before JavaScript runs, and under reduced motion, nothing is dimmed or hidden.
 */
export interface TimelineLabels { today: string; photoCredit: string; sourceLink: string; link: string; newTab: string; timelineNav: string }

/** Where the reading line sits within the space below the sticky bars (0 = under the header, 1 = bottom of the screen). */
const MARK = 0.4;
/** Distance (px) from a milestone's top to the centre of its first line (the label and the marker are both 20px tall). Keep in step with `.j-step` in globals.css. */
const ANCHOR = 10;
/** The layout with the sticky stage. Keep in step with the media query in globals.css. */
const WIDE = "(min-width: 1024px) and (min-height: 620px)";
const REDUCED = "(prefers-reduced-motion: reduce)";

interface Item { key: string; domId: string; short: string; label: string; entry: TimelineEntry }

function buildItems(entries: TimelineEntry[], labels: TimelineLabels): Item[] {
  const used = new Map<string, number>();
  return entries.map((entry) => {
    // "Today" is stored in English by admins; show it in the page's language.
    const today = entry.dateLabel === "Today";
    const base = `journey-${entry.year}`;
    const seen = (used.get(base) ?? 0) + 1;
    used.set(base, seen);
    return { key: entry.id, domId: seen > 1 ? `${base}-${seen}` : base, short: today ? labels.today : String(entry.year), label: today ? labels.today : (entry.dateLabel ?? String(entry.year)), entry };
  });
}

export function JourneyTimeline({ entries, tone = "light", labels }: { entries: TimelineEntry[]; tone?: "light" | "dark"; labels: TimelineLabels }) {
  const items = buildItems(entries, labels);
  const n = items.length;
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const railFill = useRef<HTMLSpanElement>(null);
  const segFills = useRef<(HTMLSpanElement | null)[]>([]);
  const badge = useRef<HTMLImageElement>(null);
  const goTo = useRef<(index: number) => void>(() => {});
  const shown = useRef<number | null>(null);
  const ids = items.map((i) => i.key).join("|");

  // Watch the scroll position (shared scheduler), keep milestone positions cached, and publish the result.
  useEffect(() => {
    const root = rootRef.current, list = listRef.current, aside = asideRef.current;
    if (!root || !list || !aside) return;
    const wide = window.matchMedia(WIDE);
    const reduced = window.matchMedia(REDUCED);
    const count = list.children.length;
    let rel: number[] = []; // centre of each milestone's first line, relative to the top of the list
    let inset = 0; // how much of the top of the screen the sticky bars cover
    let width = 0;
    let dirty = true;
    let onScreen = false;
    let lastIndex = -1;
    let lastRail = -1;
    const lastSeg: number[] = Array(count).fill(-1);

    const measure = () => {
      const top = list.getBoundingClientRect().top;
      rel = Array.from(list.children, (li) => li.getBoundingClientRect().top - top + ANCHOR);
      const header = document.querySelector<HTMLElement>("header[data-theme]");
      // Below `wide` the pill of years is also sticky (it sits 8px under the header).
      inset = (header?.offsetHeight ?? 0) + (wide.matches ? 0 : aside.offsetHeight + 8);
      width = window.innerWidth;
      dirty = false;
    };
    const markLine = () => inset + MARK * (window.innerHeight - inset);
    const invalidate = () => { dirty = true; requestScrollUpdate(); };

    const read = () => {
      if (!onScreen) return;
      if (dirty || window.innerWidth !== width) measure();
      const top = list.getBoundingClientRect().top;
      const anchors = rel.map((r) => top + r);
      const mark = markLine();
      const index = activeMilestone(anchors, mark);
      const progress = railProgress(anchors, mark);
      return () => {
        if (Math.abs(progress - lastRail) > 0.0005) {
          lastRail = progress;
          if (railFill.current) railFill.current.style.transform = `scaleY(${progress.toFixed(4)})`;
          for (let i = 0; i < count - 1; i++) {
            const f = segmentFill(progress, i, count);
            const el = segFills.current[i];
            if (el && Math.abs(f - lastSeg[i]) > 0.0005) { lastSeg[i] = f; el.style.transform = `scaleY(${f.toFixed(4)})`; }
          }
        }
        if (index !== lastIndex) { lastIndex = index; setActive(index); }
      };
    };

    goTo.current = (index: number) => {
      measure();
      const docTop = window.scrollY + list.getBoundingClientRect().top;
      const mark = markLine();
      // Land the milestone just below the sticky bars, and always above the reading line so it counts as reached.
      const above = Math.min(inset + 28, mark - 8);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: scrollTargetFor(docTop + rel[index], above, max), behavior: reduced.matches ? "auto" : "smooth" });
    };

    root.dataset.live = ""; // from here on, past/active/upcoming styling applies (without JS everything stays plainly visible)
    const settle = requestAnimationFrame(() => requestAnimationFrame(() => { root.dataset.animate = ""; })); // no transitions for the very first state
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) invalidate(); }, { rootMargin: "200px 0px" });
    io.observe(root);
    const ro = new ResizeObserver(invalidate); // text wrapping, images and web fonts all change positions
    ro.observe(list);
    ro.observe(root);
    wide.addEventListener("change", invalidate);
    document.fonts?.ready.then(invalidate);
    const stop = subscribeScroll(read);
    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      wide.removeEventListener("change", invalidate);
      cancelAnimationFrame(settle);
      delete root.dataset.live;
      delete root.dataset.animate;
      goTo.current = () => {};
    };
  }, [ids]);

  // With many milestones the pill of years scrolls sideways: keep the current year in view (the page itself is never moved).
  useEffect(() => {
    const nav = navRef.current;
    const cur = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (nav && cur && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2, behavior: "auto" });
  }, [active]);

  // The mascot badge on the stage acknowledges each new milestone with a small nod, and waves at "Today".
  useEffect(() => {
    const first = shown.current === null;
    const previous = shown.current;
    shown.current = active;
    const el = badge.current;
    if (first || previous === active || !el || window.matchMedia(REDUCED).matches) return;
    const last = active === n - 1;
    el.animate(
      last
        ? [{ transform: "rotate(0)" }, { transform: "rotate(14deg)", offset: 0.2 }, { transform: "rotate(-8deg)", offset: 0.45 }, { transform: "rotate(10deg)", offset: 0.7 }, { transform: "rotate(0)" }]
        : [{ transform: "translateY(0) rotate(0)" }, { transform: "translateY(-10px) rotate(-5deg)", offset: 0.4 }, { transform: "translateY(0) rotate(2deg)", offset: 0.75 }, { transform: "none" }],
      { duration: last ? 1000 : 700, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [active, n]);

  const jump = (index: number) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // let "open in new tab" and the like work
    e.preventDefault();
    goTo.current(index);
  };

  return (
    <div ref={rootRef} data-tone={tone} className="j-root">
      <aside ref={asideRef} className="j-aside">
        <nav ref={navRef} aria-label={labels.timelineNav} className="j-nav">
          <div className="j-nav-in" style={{ "--n": n, "--i": active } as React.CSSProperties}>
            <span aria-hidden className="j-pill" />
            <ol className="j-list">
              {items.map((it, i) => (
                <li key={it.key}>
                  <a href={`#${it.domId}`} onClick={jump(i)} aria-current={i === active ? "step" : undefined} data-state={milestoneState(i, active)} className="j-node">
                    <span aria-hidden className="j-dot" />
                    <span>{it.short}</span>
                  </a>
                </li>
              ))}
            </ol>
            <span aria-hidden className="j-track"><span ref={railFill} /></span>
          </div>
        </nav>

        {/* The stage: decoration for the `wide` layout. Hidden from assistive technology (the same text and photos are in the list). */}
        <div aria-hidden className="j-stage">
          {items.map((it, i) => (
            <div key={it.key} data-state={milestoneState(i, active)} data-photo={it.entry.image ? "" : undefined} className="j-panel">
              {it.entry.image && (
                <div className="j-photo"><Image src={it.entry.image.path} alt="" fill sizes="(min-width: 1024px) 40vw, 0px" className="object-cover" /></div>
              )}
              <p className="j-year">{it.short}</p>
              <p className="j-date">{it.label}</p>
            </div>
          ))}
          <Image ref={badge} src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={72} height={72} className="j-badge" />
        </div>
      </aside>

      <ol ref={listRef} className="j-steps">
        {items.map((it, i) => {
          const t = it.entry;
          return (
            <li key={it.key} id={it.domId} data-state={milestoneState(i, active)} className="j-step">
              <p aria-hidden className="j-bignum">{it.short}</p>
              <div aria-hidden className="j-cell">
                <span className="j-mark"><svg viewBox="0 0 12 12" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.3 5 8.8l4.6-5.4" /></svg></span>
                {i < n - 1 && <span className="j-seg"><span ref={(el) => { segFills.current[i] = el; }} /></span>}
              </div>
              <div className="j-content">
                <Reveal variant="stagger">
                  <div data-s style={sIndex(0)}><p className="j-label">{it.label}</p></div>
                  <div data-s style={sIndex(1)}><h3 className="j-title">{t.title}</h3></div>
                  {t.image && (
                    // In the `wide` layout the stage shows the photo, so this copy is only for assistive technology.
                    <div data-s style={sIndex(2)} className="j-figure">
                      <figure>
                        <div data-mask className="overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-lift)] ring-1 ring-black/5">
                          <div data-settle>
                            <Image src={t.image.path} alt={t.image.alt} width={720} height={480} sizes="(min-width: 768px) 480px, 100vw" className="aspect-[3/2] w-full object-cover" />
                          </div>
                        </div>
                        {(t.image.caption || t.image.credit) && (
                          <figcaption className="mt-2 text-xs text-(--j-muted)">
                            {t.image.caption}{t.image.caption && t.image.credit ? " · " : ""}{t.image.credit && <>{labels.photoCredit.replace("{credit}", t.image.credit)}</>}
                          </figcaption>
                        )}
                      </figure>
                    </div>
                  )}
                  <div data-s style={sIndex(3)}><p className="j-text">{t.body}</p></div>
                  {t.sourceUrl && (
                    <div data-s style={sIndex(4)}>
                      <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="j-source">
                        {labels.sourceLink.replace("{label}", t.sourceLabel ?? labels.link)} <ExternalIcon /><span className="sr-only"> {labels.newTab}</span>
                      </a>
                    </div>
                  )}
                </Reveal>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
