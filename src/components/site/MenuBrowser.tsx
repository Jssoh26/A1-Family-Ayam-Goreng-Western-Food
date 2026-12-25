"use client";
import { Reveal } from "./Reveal";
import { sIndex } from "@/lib/motion";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/messages";
import type { PublicCategory, PublicMenuItem } from "@/lib/public-data";
import { formatSGD } from "@/lib/money";
import { prefersReducedMotion, scrollPageTo, scrollTargetBelow } from "@/lib/page-scroll";
import { cx } from "../ui/styles";
import { track } from "./analytics";
import { FoodImage } from "./FoodImage";
import { Mascot } from "./Mascot";
import { WholeWords } from "./Sentences";

/**
 * Client-side browsing of the (server-provided, database-driven) menu.
 * In categories set to "list by popularity" (e.g. Side Dishes), dishes with a
 * popularity rank come first, best first, then the rest in the admin's order.
 * Every dish stays listed.
 */
export function MenuBrowser({ categories, items, initialCat = "all", initialQuery = "", ranks = {}, rankedCategoryIds = [] }: {
  categories: PublicCategory[]; items: PublicMenuItem[]; initialCat?: string; initialQuery?: string;
  ranks?: Record<string, number>; rankedCategoryIds?: string[];
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [cat, setCat] = useState<string>(categories.some((c) => c.slug === initialCat) ? initialCat : "all");
  // True right after a category tab was pressed: those cards enter with a stagger. Search results just appear (typing must feel instant).
  const [entering, setEntering] = useState(false);
  const q = useDeferredValue(query.trim().toLowerCase());
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barRef = useRef<HTMLDivElement>(null); // the sticky search-and-tabs bar
  const tabsRef = useRef<HTMLDivElement>(null); // its row of category tabs (scrolls sideways on narrow screens)
  const listRef = useRef<HTMLDivElement>(null); // the dishes below it
  // Set by every press on a category tab (the same tab again included): the effect below then scrolls to that category's heading.
  // The first render, a ?cat= address and typing in the search box never set it, so the page is never scrolled unasked.
  const [jump, setJump] = useState<{ slug: string; n: number } | null>(null);

  useEffect(() => {
    track("menu_impression");
  }, []);
  // A page opened with ?cat=burgers has that tab pre-selected: bring it into view in its row (the page itself stays where it is).
  useEffect(() => { centreSelectedTab(tabsRef.current, false); }, []);
  // After a press on a tab, once the list below has been rebuilt for that category: slide the page so that the category's bold heading
  // sits just under the bars stuck to the top of the screen (the site header and this bar), and keep the pressed tab in view.
  useEffect(() => {
    if (!jump) return;
    const frame = requestAnimationFrame(() => {
      const bar = barRef.current, list = listRef.current;
      if (!bar || !list) return;
      const target = (jump.slug === "all" ? null : document.getElementById(`cat-${jump.slug}`)) ?? list.querySelector("h2") ?? list;
      scrollPageTo(scrollTargetBelow(target.getBoundingClientRect().top, window.scrollY, stuckBottom(bar)));
      centreSelectedTab(tabsRef.current, true);
    });
    return () => cancelAnimationFrame(frame);
  }, [jump]);
  // Keep the filters in the address (?cat=…&q=…) so they survive a language switch, reloads and shared links.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (cat === "all") url.searchParams.delete("cat"); else url.searchParams.set("cat", cat);
    if (query.trim()) url.searchParams.set("q", query.trim().slice(0, 80)); else url.searchParams.delete("q");
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [cat, query]);
  useEffect(() => {
    if (!q) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => track("menu_search", { searchTerm: q.slice(0, 80) }), 1200);
  }, [q]);

  const filtered = useMemo(
    () =>
      items.filter(
        (i) =>
          (cat === "all" || i.categorySlug === cat) &&
          (!q || [i.name, i.nameZh, i.description, i.categoryName, ...i.tags].some((v) => v?.toLowerCase().includes(q))),
      ),
    [items, cat, q],
  );
  const grouped = useMemo(() => {
    const m = new Map<string, PublicMenuItem[]>();
    for (const i of filtered) m.set(i.categorySlug, [...(m.get(i.categorySlug) ?? []), i]);
    const byPopularity = new Set(rankedCategoryIds);
    return categories.filter((c) => m.has(c.slug)).map((c) => {
      const list = m.get(c.slug)!;
      if (!byPopularity.has(c.id)) return { c, items: list, ranked: false };
      // Stable sort: ranked dishes first by rank; unranked keep their order.
      const sorted = [...list].sort((a, b) => (ranks[a.id] ?? Infinity) - (ranks[b.id] ?? Infinity));
      return { c, items: sorted, ranked: list.some((i) => ranks[i.id]) };
    });
  }, [filtered, categories, ranks, rankedCategoryIds]);

  return (
    <div>
      <div ref={barRef} className="sticky top-16 z-30 -mx-4 border-b border-line bg-cream/95 px-4 pb-3 pt-4 backdrop-blur sm:top-18 sm:rounded-b-2xl">
        <label htmlFor="menu-search" className="sr-only">{t.menu.searchLabel}</label>
        <input
          id="menu-search"
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setEntering(false); }}
          placeholder={t.menu.searchPlaceholder}
          className="w-full rounded-full border border-line bg-white px-5 py-3 text-base shadow-sm focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/30"
          autoComplete="off"
          enterKeyHint="search"
        />
        <div ref={tabsRef} className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label={t.menu.categories}>
          {[{ slug: "all", name: t.menu.all, id: "all" }, ...categories].map((c) => (
            <button
              key={c.slug}
              role="tab"
              aria-selected={cat === c.slug}
              onClick={() => {
                setCat(c.slug);
                setEntering(true);
                setJump((j) => ({ slug: c.slug, n: (j?.n ?? 0) + 1 }));
                if (c.slug !== "all") track("category_select", { categoryId: c.id });
              }}
              className={cx("shrink-0 rounded-full px-4 py-2 text-sm font-semibold pointer-coarse:min-h-11 transition-[background-color,color,box-shadow,scale] duration-(--dur-base) ease-(--ease-std) active:scale-95", cat === c.slug ? "bg-charcoal text-cream" : "bg-white text-ink ring-1 ring-line hover:ring-charcoal/40")}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{fmt(t.menu.shown, { n: filtered.length })}</p>
      <div ref={listRef}>
        {grouped.length === 0 ? (
          <div className="py-16 text-center">
            <Mascot src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={400} height={400} sizes="88px" blink className="mx-auto mb-4 w-fit"
              imageClassName="size-[88px] rounded-full ring-4 ring-yolk/60" />
            <p className="font-display text-xl font-semibold">{fmt(t.menu.noMatch, { q: query })}</p>
            <button className="mt-3 font-semibold text-leaf-deep underline" onClick={() => { setQuery(""); setCat("all"); setEntering(true); }}>{t.menu.clear}</button>
          </div>
        ) : (
          grouped.map(({ c, items: list, ranked }) => (
            <section key={`${cat}:${c.slug}`} className="mt-10" aria-labelledby={`cat-${c.slug}`}>
              <h2 id={`cat-${c.slug}`} className="font-display text-2xl font-bold text-charcoal sm:text-3xl">
                {c.name} {c.nameZh && <span className="ml-2 text-lg font-normal text-muted" lang="zh">{c.nameZh}</span>}
              </h2>
              {c.description && <p className="mt-1 text-muted">{c.description}</p>}
              {ranked && <p className="mt-1 text-sm text-muted">{t.menu.rankedNote}</p>}
              <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
                {list.map((i, n) => <Reveal as="li" key={i.id} index={n} cols={3} enter={entering} className="card-cell"><MenuCard item={i} rank={ranked && ranks[i.id] <= 3 ? ranks[i.id] : undefined} /></Reveal>)}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * The bottom edge (px from the top of the screen) of everything stuck to the top while the list is read: the site header plus the
 * search-and-tabs bar, whose own `top` (set in its classes) is the header's height. Measured, so it follows the real sizes (a taller
 * bar on touch screens, a bigger header from the `sm` breakpoint, a translated label that wraps) instead of a fixed number.
 * If the bar were not sticky, only the header's clearance (the page's scroll padding) counts.
 */
function stuckBottom(bar: HTMLElement): number {
  const style = getComputedStyle(bar);
  const stuck = style.position === "sticky" ? (parseFloat(style.top) || 0) + bar.offsetHeight : 0;
  return Math.max(stuck, parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
}

/** Scrolls the row of tabs sideways (the row only, never the page) so the selected tab is in the middle of it, or as near as the row allows. */
function centreSelectedTab(row: HTMLElement | null, animate: boolean) {
  const tab = row?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (!row || !tab) return;
  const left = row.scrollLeft + (tab.getBoundingClientRect().left - row.getBoundingClientRect().left) - (row.clientWidth - tab.offsetWidth) / 2;
  row.scrollTo({ left: Math.max(0, left), behavior: animate && !prefersReducedMotion() ? "smooth" : "instant" });
}

export interface PriceLabels { askAtStall: string; priceConfirming: string }
const PRICE_EN: PriceLabels = { askAtStall: "Ask at stall", priceConfirming: "Price being confirmed" };

export function PriceTag({ price, promoPrice, labels = PRICE_EN }: { price: string | null; promoPrice: string | null; labels?: PriceLabels }) {
  if (price === null) return <span className="whitespace-nowrap rounded-full bg-cream-deep px-3 py-1 text-xs font-semibold text-ink" title={labels.priceConfirming}>{labels.askAtStall}</span>;
  return promoPrice ? (
    <span className="text-right">
      <span className="block text-xs text-muted line-through">{formatSGD(price)}</span>
      <span className="block rounded-full bg-chili-deep px-3 py-1 font-bold text-white">{formatSGD(promoPrice)}</span>
    </span>
  ) : (
    <span className="rounded-full bg-yolk px-3 py-1 font-bold text-charcoal">{formatSGD(price)}</span>
  );
}

/** "Ubi Avenue 1: $9.90 · Not at Tampines Street 43" — only where an outlet differs. */
export function OutletPriceNotes({ notes, className }: { notes: PublicMenuItem["outletNotes"]; className?: string }) {
  const { t } = useI18n();
  if (!notes.length) return null;
  return (
    <p className={cx("text-xs text-muted", className)}>
      {notes.map((n, i) => (
        <span key={n.outlet}>{i > 0 && " · "}{!n.available ? fmt(t.menu.notAt, { outlet: n.outlet }) : fmt(t.menu.outletPrice, { outlet: n.outlet, price: n.price ? formatSGD(n.price) : t.menu.priceAtStall })}</span>
      ))}
    </p>
  );
}

export function MenuCardLink({ item, children }: { item: PublicMenuItem; children: React.ReactNode }) {
  const { href } = useI18n();
  return (
    <Link href={href(`/menu/${item.slug}`)} data-cursor="card" onClick={() => track("item_click", { menuItemId: item.id })}
      className={cx("card-lift group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]", !item.isAvailable && "opacity-70")}>
      {children}
    </Link>
  );
}

export function MenuCard({ item, rank }: { item: PublicMenuItem; rank?: number }) {
  const { t } = useI18n();
  return (
    <MenuCardLink item={item}>
      <FoodImage image={item.image} name={item.name} className="aspect-[4/3]" labels={t.food} />
      <div className="flex flex-1 flex-col p-3.5 sm:p-5">
        <div data-s style={sIndex(1)} className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:gap-3">
          <h3 className="font-display leading-snug font-bold text-balance text-charcoal sm:text-lg">
            <WholeWords text={item.name} />
            {item.nameZh && <span className="mt-0.5 block text-sm font-normal text-muted" lang="zh">{item.nameZh}</span>}
          </h3>
          <PriceTag price={item.price} promoPrice={item.promoPrice} labels={t.menu} />
        </div>
        {item.description && <p data-s style={sIndex(2)} className="mt-2 line-clamp-2 text-sm text-muted">{item.description}</p>}
        <OutletPriceNotes notes={item.outletNotes} className="mt-2" />
        <div data-s style={sIndex(3)} className="mt-auto flex flex-wrap gap-1.5 pt-3">
          {!item.isAvailable && <span className="rounded-full bg-charcoal px-2.5 py-0.5 text-xs font-semibold text-cream">{t.menu.unavailable}</span>}
          {rank && <span className="rounded-full bg-chili-deep px-2.5 py-0.5 text-xs font-semibold text-white">{fmt(t.menu.mostViewed, { n: rank })}</span>}
          {item.isFeatured && <span className="rounded-full bg-leaf/12 px-2.5 py-0.5 text-xs font-semibold text-leaf-deep">{t.menu.chefPick}</span>}
          {item.tags.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-cream-deep px-2.5 py-0.5 text-xs font-medium text-ink">{t}</span>)}
        </div>
      </div>
    </MenuCardLink>
  );
}
