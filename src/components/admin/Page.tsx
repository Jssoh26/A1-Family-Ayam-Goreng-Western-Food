import Link from "next/link";
import { cx } from "@/components/ui/styles";

export function PageHeader({ title, description, actions, back }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && <Link href={back.href} className="text-sm text-muted hover:underline">← {back.label}</Link>}
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-charcoal sm:text-3xl">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Panel({ title, children, className, actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={cx("rounded-2xl border border-line/70 bg-white p-4 shadow-sm sm:p-5", className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="min-w-0 break-words text-base font-semibold text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** A plain table. On a small screen it scrolls sideways: the frame can be focused, so the arrow keys move it too, and it is named after its columns. */
export function Table({ head, children, empty }: { head: React.ReactNode[]; children: React.ReactNode; empty?: React.ReactNode }) {
  return (
    <div className="table-wrap relative -mx-4 overflow-x-auto sm:mx-0" role="region" tabIndex={0} aria-label={`Table: ${head.filter((h) => typeof h === "string" && h).join(", ")}`}>
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs tracking-wide text-muted uppercase">
            {head.map((h, i) => <th key={i} scope="col" className="px-3 py-2 font-semibold">{h || <span className="sr-only">Actions</span>}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/60">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export const td = "px-3 py-2.5 align-top";

/** Server-rendered pagination using query strings. */
export function Pager({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="mt-3 text-xs text-muted">{total} record(s)</p>;
  const href = (p: number) => "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) as Record<string, string>, page: String(p) }).toString();
  return (
    <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
      <span className="text-muted">Page {page} of {pages} · {total} records</span>
      <span className="flex gap-2">
        {page > 1 && <Link className="rounded-lg border border-line px-3 py-1.5 hover:bg-cream" href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className="rounded-lg border border-line px-3 py-1.5 hover:bg-cream" href={href(page + 1)}>Next</Link>}
      </span>
    </nav>
  );
}

export function Stat({ label, value, sub, warn }: { label: string; value: React.ReactNode; sub?: React.ReactNode; warn?: boolean }) {
  return (
    <div className={cx("rounded-2xl border bg-white p-4 shadow-sm", warn ? "border-yolk-deep" : "border-line/70")}>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink tabular-nums">{value}</p>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}
