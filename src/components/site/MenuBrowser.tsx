"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { PublicCategory, PublicMenuItem } from "@/lib/public-data";
import { formatSGD } from "@/lib/money";
import { cx } from "../ui/styles";
import { track } from "./analytics";
import { FoodImage } from "./FoodImage";

/** Client-side browsing of the (server-provided, database-driven) menu. */
export function MenuBrowser({ categories, items }: { categories: PublicCategory[]; items: PublicMenuItem[] }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string>("all");
  const q = useDeferredValue(query.trim().toLowerCase());
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    track("menu_impression");
  }, []);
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
    return categories.filter((c) => m.has(c.slug)).map((c) => ({ c, items: m.get(c.slug)! }));
  }, [filtered, categories]);

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-4 border-b border-line bg-cream/95 px-4 pb-3 pt-4 backdrop-blur sm:top-18 sm:mx-0 sm:rounded-b-2xl">
        <label htmlFor="menu-search" className="sr-only">Search the menu</label>
        <input
          id="menu-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search — e.g. chicken chop, spaghetti, burger"
          className="w-full rounded-full border border-line bg-white px-5 py-3 text-base shadow-sm focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/30"
          autoComplete="off"
          enterKeyHint="search"
        />
        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Menu categories">
          {[{ slug: "all", name: "All", id: "all" }, ...categories].map((c) => (
            <button
              key={c.slug}
              role="tab"
              aria-selected={cat === c.slug}
              onClick={() => {
                setCat(c.slug);
                if (c.slug !== "all") track("category_select", { categoryId: c.id });
              }}
              className={cx("shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition", cat === c.slug ? "bg-charcoal text-cream" : "bg-white text-ink ring-1 ring-line hover:ring-charcoal/40")}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{filtered.length} dishes shown</p>
      {grouped.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-display text-xl font-semibold">No dishes match &ldquo;{query}&rdquo;.</p>
          <button className="mt-3 font-semibold text-leaf-deep underline" onClick={() => { setQuery(""); setCat("all"); }}>Clear search</button>
        </div>
      ) : (
        grouped.map(({ c, items: list }) => (
          <section key={c.slug} className="mt-10" aria-labelledby={`cat-${c.slug}`}>
            <h2 id={`cat-${c.slug}`} className="font-display text-2xl font-bold text-charcoal sm:text-3xl">
              {c.name} {c.nameZh && <span className="ml-2 text-lg font-normal text-muted" lang="zh">{c.nameZh}</span>}
            </h2>
            {c.description && <p className="mt-1 text-muted">{c.description}</p>}
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((i) => <li key={i.id}><MenuCard item={i} /></li>)}</ul>
          </section>
        ))
      )}
    </div>
  );
}

export function PriceTag({ price, promoPrice }: { price: string | null; promoPrice: string | null }) {
  if (price === null) return <span className="whitespace-nowrap rounded-full bg-cream-deep px-3 py-1 text-xs font-semibold text-ink" title="Price being confirmed">Ask at stall</span>;
  return promoPrice ? (
    <span className="text-right">
      <span className="block text-xs text-muted line-through">{formatSGD(price)}</span>
      <span className="block rounded-full bg-chili px-3 py-1 font-bold text-white">{formatSGD(promoPrice)}</span>
    </span>
  ) : (
    <span className="rounded-full bg-yolk px-3 py-1 font-bold text-charcoal">{formatSGD(price)}</span>
  );
}

/** "Ubi Avenue 1: $9.90 · Not at Tampines Street 43" — only where an outlet differs. */
export function OutletPriceNotes({ notes, className }: { notes: PublicMenuItem["outletNotes"]; className?: string }) {
  if (!notes.length) return null;
  return (
    <p className={cx("text-xs text-muted", className)}>
      {notes.map((n, i) => (
        <span key={n.outlet}>{i > 0 && " · "}{!n.available ? `Not at ${n.outlet}` : `${n.outlet}: ${n.price ? formatSGD(n.price) : "price at stall"}`}</span>
      ))}
    </p>
  );
}

export function MenuCardLink({ item, children }: { item: PublicMenuItem; children: React.ReactNode }) {
  return (
    <Link href={`/menu/${item.slug}`} onClick={() => track("item_click", { menuItemId: item.id })}
      className={cx("group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]", !item.isAvailable && "opacity-70")}>
      {children}
    </Link>
  );
}

export function MenuCard({ item }: { item: PublicMenuItem }) {
  return (
    <MenuCardLink item={item}>
      <FoodImage image={item.image} name={item.name} className="aspect-[4/3]" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold leading-snug text-charcoal">
            {item.name}
            {item.nameZh && <span className="mt-0.5 block text-sm font-normal text-muted" lang="zh">{item.nameZh}</span>}
          </h3>
          <PriceTag price={item.price} promoPrice={item.promoPrice} />
        </div>
        {item.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{item.description}</p>}
        <OutletPriceNotes notes={item.outletNotes} className="mt-2" />
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          {!item.isAvailable && <span className="rounded-full bg-charcoal px-2.5 py-0.5 text-xs font-semibold text-cream">Currently unavailable</span>}
          {item.isFeatured && <span className="rounded-full bg-leaf/12 px-2.5 py-0.5 text-xs font-semibold text-leaf-deep">Popular</span>}
          {item.tags.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-cream-deep px-2.5 py-0.5 text-xs font-medium text-ink">{t}</span>)}
        </div>
      </div>
    </MenuCardLink>
  );
}
