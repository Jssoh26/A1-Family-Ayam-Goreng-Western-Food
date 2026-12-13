"use client";
import Link from "next/link";
import { useState } from "react";
import { cx, input } from "@/components/ui/styles";
import { useListNav } from "./ListNav";

export interface PageInfoProps { page: number; pages: number; total: number; from: number; to: number; pageSize: number }

/** Page numbers to show: always first and last, plus a window around the current page. */
export function pageWindow(page: number, pages: number): (number | "gap")[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(p - sorted[i - 1] === 2 ? p - 1 : "gap");
    out.push(p);
  });
  return out;
}

export const pluralNoun = (noun: string, n: number) => (n === 1 ? noun : /[^aeiou]y$/.test(noun) ? noun.slice(0, -1) + "ies" : noun + "s");

export function Pagination({ info, noun = "record" }: { info: PageInfoProps; noun?: string }) {
  const { hrefFor, navigate } = useListNav();
  const [jump, setJump] = useState("");
  const { page, pages, total, from, to, pageSize } = info;
  const nouns = pluralNoun(noun, total);
  if (total <= pageSize) {
    return <p className="mt-3 text-xs text-muted">{total === 0 ? "" : `${total} ${nouns}`}</p>;
  }
  const go = (p: number) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate({ page: String(p) }, { push: true });
  };
  const linkCls = "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-line px-3 text-sm hover:bg-cream";
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted" aria-live="polite">Showing <strong className="text-ink">{from}–{to}</strong> of <strong className="text-ink">{total}</strong> {nouns} · Page {page} of {pages}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {page > 1 && <Link className={linkCls} href={hrefFor({ page: String(page - 1) })} onClick={go(page - 1)} rel="prev">‹ Prev</Link>}
        {pageWindow(page, pages).map((p, i) => p === "gap"
          ? <span key={`g${i}`} className="px-1 text-muted" aria-hidden>…</span>
          : p === page
            ? <span key={p} aria-current="page" className={cx(linkCls, "border-charcoal bg-charcoal font-semibold text-cream hover:bg-charcoal")}>{p}</span>
            : <Link key={p} className={linkCls} href={hrefFor({ page: String(p) })} onClick={go(p)} aria-label={`Page ${p}`}>{p}</Link>)}
        {page < pages && <Link className={linkCls} href={hrefFor({ page: String(page + 1) })} onClick={go(page + 1)} rel="next">Next ›</Link>}
        {pages > 3 && (
          <form className="ml-1 flex items-center gap-1" onSubmit={(e) => {
            e.preventDefault();
            const n = Math.trunc(Number(jump));
            if (n >= 1 && n <= pages) { navigate({ page: String(n) }, { push: true }); setJump(""); }
          }}>
            <label className="sr-only" htmlFor="jump-page">Go to page</label>
            <input id="jump-page" type="number" min={1} max={pages} value={jump} onChange={(e) => setJump(e.target.value)} placeholder="Page" className={cx(input, "h-9 w-24! min-w-24 px-2.5 py-1 text-sm")} />
            <button className={cx(linkCls, "font-semibold")} type="submit">Go</button>
          </form>
        )}
      </div>
    </nav>
  );
}
