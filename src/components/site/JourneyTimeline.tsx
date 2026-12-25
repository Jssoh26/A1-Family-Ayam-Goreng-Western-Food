"use client";
import Image from "next/image";
import { useEffect, useRef, type CSSProperties } from "react";
import { appear, drift, gapFills, headLine } from "@/lib/journey-scroll";
import { calmMotion } from "@/lib/motion-pref";
import type { TimelineEntry } from "@/lib/public-data";
import { ExternalLabel } from "./Icons";
import { requestScrollUpdate, subscribeScroll } from "./scroll-engine";

/**
 * Our Journey: a vertical gold line with one marker per published milestone (2000 / 2012 / 2019 / Today today; the count is not
 * fixed). From 768px the milestones alternate, the big year on one side of the line and the text on the other, flipping each row;
 * below that the year sits above its text beside a line on the left.
 *
 * It is scrubbed by the scroll position, not triggered by it. On every scroll frame the shared scroll engine (scroll-engine.ts)
 * reads where each marker is and writes three numbers on each milestone (--p, --d, --f: see src/lib/journey-scroll.ts, which is
 * unit-tested); the CSS (globals.css, "Our Journey timeline") turns them into the year rising in, the text following it part by
 * part, the marker filling and the line drawing down to it. Nothing is time-based, so it plays backwards when scrolling up and
 * is right after a fast scroll, a resize or an opened #journey-2019 address. The page is never pinned and scrolling is never taken over.
 *
 * Measuring is cached (positions are recomputed only when the layout changes: resize, fonts, images, language), so a scroll frame
 * costs one layout read. Before JavaScript runs nothing is written and everything stays plainly visible.
 *
 * With motion off (the footer switch, or a device that asks for less) it keeps the same scrubbing but only the calm part of it: the numbers that drive fades and the gold line and markers
 * filling are still written (--p, --f), the one that drives the sideways drift is not (--d), and globals.css cancels every slide, zoom
 * and drift. So the line still fills as far as the reader has scrolled and the text still fades in, but nothing moves.
 */
export interface TimelineLabels { today: string; photoCredit: string; sourceLink: string; link: string; newTab: string }

/** Smallest change worth writing to the page. The end values (0 and 1) are always written exactly. */
const EPSILON = 0.002;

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

/** True when `next` is far enough from `last` to be worth writing (or is an end value that has not been written yet). */
const changed = (next: number, last: number) => Math.abs(next - last) > EPSILON || (next !== last && (next === 0 || next === 1));

export function JourneyTimeline({ entries, tone = "light", labels }: { entries: TimelineEntry[]; tone?: "light" | "dark"; labels: TimelineLabels }) {
  const items = buildItems(entries, labels);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const ids = items.map((i) => i.key).join("|");

  useEffect(() => {
    const root = rootRef.current, list = listRef.current;
    if (!root || !list) return;
    const steps = Array.from(list.children) as HTMLElement[];
    const dots = steps.map((li) => li.querySelector<HTMLElement>(".j-dot"));
    const fills = steps.map((li) => li.querySelector<HTMLElement>(".j-seg-fill"));
    const reduced = calmMotion;
    const lastP = steps.map(() => -1), lastD = steps.map(() => -9), lastF = steps.map(() => -1);
    let rel: number[] = []; // centre of each marker, relative to the top of the list
    let length = 0; // height of the list (the line ends there)
    let width = 0;
    let dirty = true;
    let onScreen = false;
    let started = false;

    const measure = () => {
      const top = list.getBoundingClientRect().top;
      rel = dots.map((dot) => { const r = dot?.getBoundingClientRect(); return r ? r.top - top + r.height / 2 : 0; });
      length = list.getBoundingClientRect().height;
      width = window.innerWidth;
      dirty = false;
    };
    const invalidate = () => { dirty = true; requestScrollUpdate(); };
    const clear = () => {
      for (const li of steps) { li.style.removeProperty("--p"); li.style.removeProperty("--d"); }
      for (const f of fills) f?.style.removeProperty("--f");
      lastP.fill(-1); lastD.fill(-9); lastF.fill(-1);
      delete root.dataset.live;
    };

    const read = () => {
      // The first reading arms every milestone, even while the section is far below the screen, so that milestones are already
      // waiting (not yet arrived) by the time the reader scrolls near them. After that, nothing runs while it is off screen.
      if (started && !onScreen) return;
      started = true;
      if (dirty || window.innerWidth !== width) measure();
      const top = list.getBoundingClientRect().top;
      const height = window.innerHeight;
      const anchors = rel.map((r) => top + r);
      const p = anchors.map((a) => appear(a, height));
      const d = reduced.matches ? null : anchors.map((a) => drift(a, height)); // the drift is movement: not for visitors who asked for less of it
      const f = gapFills([...anchors, top + length], headLine(height));
      return () => {
        root.dataset.live = ""; // the end-to-end tests wait for this
        for (let i = 0; i < steps.length; i++) {
          const li = steps[i];
          if (changed(p[i], lastP[i])) { lastP[i] = p[i]; li.style.setProperty("--p", p[i].toFixed(3)); }
          if (d && changed(d[i], lastD[i])) { lastD[i] = d[i]; li.style.setProperty("--d", d[i].toFixed(3)); }
          const el = fills[i];
          if (el && changed(f[i] ?? 0, lastF[i])) { lastF[i] = f[i] ?? 0; el.style.setProperty("--f", (f[i] ?? 0).toFixed(4)); }
        }
      };
    };

    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) invalidate(); }, { rootMargin: "200px 0px" });
    io.observe(root);
    const ro = new ResizeObserver(invalidate); // text wrapping, images and web fonts all change positions
    ro.observe(list);
    document.fonts?.ready.then(invalidate);
    // The setting can change while the page is open: start again from nothing, so a stale drift is never left behind.
    const onMotionPreference = () => { clear(); started = false; invalidate(); };
    reduced.addEventListener("change", onMotionPreference);
    const stop = subscribeScroll(read);
    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      reduced.removeEventListener("change", onMotionPreference);
      clear();
    };
  }, [ids]);

  return (
    <div ref={rootRef} data-tone={tone} className="j-root">
      <ol ref={listRef} role="list" className="j-steps">
        {items.map((it, i) => {
          const t = it.entry;
          let k = 0; // position of each part within the milestone: later parts arrive a little later
          const part = (): CSSProperties => ({ "--k": k++ }) as CSSProperties;
          return (
            <li key={it.key} id={it.domId} data-flip={i % 2 === 1 ? "" : undefined} className="j-step">
              <span aria-hidden className="j-dot" />
              <span aria-hidden className="j-seg"><span className="j-seg-fill" /></span>
              {/* The big year: decoration (the label below says the same). */}
              <p aria-hidden className={/^\d+$/.test(it.short) ? "j-year" : "j-year j-word"}>{it.short}</p>
              <div className="j-content">
                <p className="j-part j-label" style={part()}>{it.label}</p>
                <h3 className="j-part j-title" style={part()}>{t.title}</h3>
                {t.image && (
                  <figure className="j-part j-figure" style={part()}>
                    <div className="j-photo">
                      <Image src={t.image.path} alt={t.image.alt} width={720} height={480} sizes="(min-width: 768px) 40vw, 90vw" className="aspect-[3/2] w-full object-cover" />
                    </div>
                    {(t.image.caption || t.image.credit) && (
                      <figcaption className="mt-2 text-xs text-(--j-muted)">
                        {t.image.caption}{t.image.caption && t.image.credit ? " · " : ""}{t.image.credit && <>{labels.photoCredit.replace("{credit}", t.image.credit)}</>}
                      </figcaption>
                    )}
                  </figure>
                )}
                <p className="j-part j-text" style={part()}>{t.body}</p>
                {t.sourceUrl && (
                  <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="j-part j-source" style={part()}>
                    <ExternalLabel text={labels.sourceLink.replace("{label}", t.sourceLabel ?? labels.link)} /><span className="sr-only"> {labels.newTab}</span>
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
