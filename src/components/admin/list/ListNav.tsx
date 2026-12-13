"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { cx, input } from "@/components/ui/styles";

type Patch = Record<string, string | null | undefined>;
interface ListNavValue {
  /** Updates the URL query (null/"" removes a key). Resets to page 1 unless `page` is in the patch. */
  navigate: (patch: Patch, opts?: { push?: boolean }) => void;
  hrefFor: (patch: Patch) => string;
  pending: boolean;
  params: URLSearchParams;
}

const ListNavContext = createContext<ListNavValue | null>(null);

export function useListNav(): ListNavValue {
  const v = useContext(ListNavContext);
  if (!v) throw new Error("useListNav must be used inside <ListNavProvider>");
  return v;
}

export function ListNavProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const params = useMemo(() => new URLSearchParams(sp.toString()), [sp]);
  const hrefFor = useCallback((patch: Patch) => {
    const next = new URLSearchParams(params.toString());
    if (!("page" in patch)) next.delete("page");
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (next.get("page") === "1") next.delete("page");
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [params, pathname]);
  const navigate = useCallback((patch: Patch, opts?: { push?: boolean }) => {
    const href = hrefFor(patch);
    startTransition(() => {
      if (opts?.push) router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    });
  }, [hrefFor, router]);
  const value = useMemo(() => ({ navigate, hrefFor, pending, params }), [navigate, hrefFor, pending, params]);
  return <ListNavContext.Provider value={value}>{children}</ListNavContext.Provider>;
}

/** Live search: updates the results as you type (debounced), keeps other filters, resets to page 1. */
export function SearchBox({ placeholder = "Search…", label = "Search", name = "q" }: { placeholder?: string; label?: string; name?: string }) {
  const { navigate, pending, params } = useListNav();
  const urlValue = params.get(name) ?? "";
  const [value, setValue] = useState(urlValue);
  const [lastUrl, setLastUrl] = useState(urlValue);
  // Keep the box in sync when the URL changes elsewhere (e.g. "Clear filters" or back button).
  if (urlValue !== lastUrl) {
    setLastUrl(urlValue);
    setValue(urlValue);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function schedule(v: string) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (v.trim() !== urlValue) navigate({ [name]: v.trim() || null }); }, 350);
  }
  return (
    <label className="block w-full text-xs font-semibold text-muted sm:w-80">{label}
      <span className="relative mt-1 block">
        <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" strokeLinecap="round" /></svg>
        <input
          type="search" value={value} placeholder={placeholder} autoComplete="off" spellCheck={false} maxLength={80}
          onChange={(e) => { setValue(e.target.value); schedule(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (timer.current) clearTimeout(timer.current); navigate({ [name]: value.trim() || null }); }
            if (e.key === "Escape" && value) { e.preventDefault(); setValue(""); schedule(""); }
          }}
          className={cx(input, "py-2 pl-9 font-normal [&::-webkit-search-cancel-button]:hidden", value || pending ? "pr-14" : "pr-3")}
        />
        <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {pending && <span role="status" aria-label="Loading results" className="size-4 animate-spin rounded-full border-2 border-leaf border-t-transparent" />}
          {value && (
            <button type="button" aria-label="Clear search" onClick={() => { setValue(""); if (timer.current) clearTimeout(timer.current); navigate({ [name]: null }); }}
              className="rounded-full px-1.5 text-base leading-none text-muted hover:bg-charcoal/5 hover:text-ink">×</button>
          )}
        </span>
      </span>
    </label>
  );
}

/** A filter that applies as soon as it changes. */
export function FilterSelect({ name, label, options, allLabel = "All" }: {
  name: string; label: string; options: { value: string; label: string }[]; allLabel?: string | null;
}) {
  const { navigate, params } = useListNav();
  return (
    <label className="block w-full text-xs font-semibold text-muted sm:w-auto">{label}
      <select value={params.get(name) ?? ""} onChange={(e) => navigate({ [name]: e.target.value || null })} className={cx(input, "mt-1 py-2 pr-8 font-normal sm:min-w-44 sm:max-w-72")}>
        {allLabel !== null && <option value="">{allLabel}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** A date filter (YYYY-MM-DD) kept in the address like the other filters. */
export function FilterDate({ name, label }: { name: string; label: string }) {
  const { navigate, params } = useListNav();
  return (
    <label className="block w-full text-xs font-semibold text-muted sm:w-auto">{label}
      <input type="date" value={params.get(name) ?? ""} onChange={(e) => navigate({ [name]: e.target.value || null })} className={cx(input, "mt-1 py-2 font-normal")} />
    </label>
  );
}

/** Clears search, filters and sort (keeps nothing but the path). Only shown when something is set. */
export function ClearFilters({ keys }: { keys: string[] }) {
  const { navigate, params } = useListNav();
  const active = keys.some((k) => params.get(k));
  if (!active) return null;
  return (
    <button type="button" onClick={() => navigate(Object.fromEntries(keys.map((k) => [k, null])))}
      className="self-end rounded-full px-3 py-2 text-sm font-semibold text-leaf-deep hover:bg-leaf/10">Clear filters</button>
  );
}
