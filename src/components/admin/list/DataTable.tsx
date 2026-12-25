"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ConfirmDialog, type ConfirmOptions } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/components/ui/styles";
import type { ActionResult } from "@/lib/action-result";
import { useListNav } from "./ListNav";
import { Pagination, pluralNoun, type PageInfoProps } from "./Pagination";

export interface Column { label: string; sort?: string; className?: string }
export interface Row {
  id: string;
  /** Short human name for confirmations and screen readers, e.g. "Chicken chop" or "S-000123". */
  label: string;
  cells: React.ReactNode[];
  editHref?: string;
  /** Why this row can't be opened for editing; the Edit icon stays visible but greyed out. */
  editDisabled?: string;
  /** Set false to remove the row from selection and grey out its delete control (e.g. already voided). */
  actionable?: boolean;
  /** Set false to grey out only the delete/archive control (e.g. already archived, but can still be restored in bulk). */
  deletable?: boolean;
  /** Why delete/archive is unavailable for this row; shown on the greyed-out icon. */
  deleteDisabled?: string;
  muted?: boolean;
}
export interface BulkOp {
  op: string;
  label: string;
  tone?: "danger" | "default";
  confirm: Omit<ConfirmOptions, "items" | "count">;
}
type Handler = (input: { op: string; ids?: string[]; all?: boolean; qs?: string; reason?: string }) => Promise<ActionResult>;

const ICON = "inline-flex size-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-leaf";
const TONE = {
  edit: "text-leaf-deep hover:bg-leaf/10",
  danger: "text-danger hover:bg-danger/10",
  off: "cursor-not-allowed text-muted/40",
} as const;
const EditSvg = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-[1.1rem]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M13.5 3.5l3 3L7 16H4v-3z" strokeLinejoin="round" /><path d="M11.5 5.5l3 3" /></svg>
);
/** For records that are opened to view, not edited (sales, expenses, documents, enquiries). */
const OpenSvg = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-[1.1rem]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" strokeLinejoin="round" /><circle cx="10" cy="10" r="2.3" /></svg>
);
const BinSvg = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-[1.1rem]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10" strokeLinejoin="round" strokeLinecap="round" /></svg>
);

/**
 * One row action. Always rendered, so actions never jump around or vanish. When `disabled` holds a
 * reason the icon is grey, does nothing when clicked or activated from the keyboard, and stays
 * focusable so keyboard and screen-reader users can still hear why. This is only a guide: every
 * action is checked again on the server.
 */
function RowAction({ label, tip, tone, disabled, href, onClick, children }: {
  label: string; tip: string; tone: "edit" | "danger"; disabled?: string; href?: string; onClick?: () => void; children: React.ReactNode;
}) {
  const id = useId();
  const tipBox = (
    <span id={id} role="tooltip"
      className="pointer-events-none absolute right-0 bottom-full z-20 mb-1 w-max max-w-60 rounded-lg bg-charcoal px-2.5 py-1.5 text-left text-xs leading-snug font-normal whitespace-normal text-cream opacity-0 shadow-lg transition-opacity group-hover/act:opacity-100 group-focus-within/act:opacity-100">
      {disabled ?? tip}
    </span>
  );
  return (
    <span className="group/act relative inline-flex">
      {disabled ? (
        <button type="button" aria-disabled="true" aria-label={`${label} (not available)`} aria-describedby={id} className={cx(ICON, TONE.off)} onClick={(e) => e.preventDefault()}>
          {children}
        </button>
      ) : href ? (
        <Link href={href} aria-label={label} className={cx(ICON, TONE[tone])}>{children}</Link>
      ) : (
        <button type="button" aria-label={label} className={cx(ICON, TONE[tone])} onClick={onClick}>{children}</button>
      )}
      {tipBox}
    </span>
  );
}

/**
 * Admin list table: numbered rows that continue across pages, per-row edit and delete/archive
 * controls, selection with bulk actions (this page or all matching records) and pagination.
 * All changes go through `action`, a server action that re-checks permissions and validates input.
 */
export function DataTable({ columns, rows, info, action, bulk = [], rowDelete, deleteDenied, editLabel = "Edit", empty, noun = "record", selectable }: {
  columns: Column[];
  rows: Row[];
  info: PageInfoProps;
  action?: Handler;
  bulk?: BulkOp[];
  /** The per-row delete/archive action. Pass it even when the user may not use it, so the icon stays visible. */
  rowDelete?: BulkOp;
  /** Why the current user can't use `rowDelete` (permissions). Used when `action` is not given. */
  deleteDenied?: string;
  editLabel?: string;
  empty?: React.ReactNode;
  noun?: string;
  /** Defaults to true when there are bulk actions. */
  selectable?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { pending, params, navigate } = useListNav();
  const canSelect = Boolean(action) && (selectable ?? bulk.length > 0);
  const selectableRows = rows.filter((r) => r.actionable !== false);
  const idsKey = rows.map((r) => r.id).join(",");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [lastKey, setLastKey] = useState(idsKey);
  if (lastKey !== idsKey) { // new page / filter / refresh: start a fresh selection
    setLastKey(idsKey);
    setSelected(new Set());
    setAllMatching(false);
  }
  const [dialog, setDialog] = useState<{ op: BulkOp; ids: string[]; all: boolean } | null>(null);
  const headerBox = useRef<HTMLInputElement>(null);
  const pageAll = selectableRows.length > 0 && selectableRows.every((r) => selected.has(r.id));
  const pageSome = selectableRows.some((r) => selected.has(r.id));
  useEffect(() => { if (headerBox.current) headerBox.current.indeterminate = pageSome && !pageAll; }, [pageSome, pageAll]);

  const filterQs = useMemo(() => { const p = new URLSearchParams(params.toString()); p.delete("page"); return p.toString(); }, [params]);
  const count = allMatching ? info.total : selected.size;
  const sort = params.get("sort");
  const dir = params.get("dir") === "asc" ? "asc" : "desc";

  function toggle(id: string) {
    setAllMatching(false);
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }
  function togglePage() {
    setAllMatching(false);
    setSelected(pageAll ? new Set() : new Set(selectableRows.map((r) => r.id)));
  }

  async function run(reason: string): Promise<string | void> {
    if (!dialog || !action) return;
    const res = await action({ op: dialog.op.op, ids: dialog.all ? undefined : dialog.ids, all: dialog.all || undefined, qs: dialog.all ? filterQs : undefined, reason: reason || undefined });
    if (!res.ok) return res.message + (res.errors?.length ? ` ${res.errors.join(" ")}` : "");
    setDialog(null);
    setSelected(new Set());
    setAllMatching(false);
    toast({ message: res.message, tone: "success" });
    router.refresh();
  }

  const labels = (ids: string[]) => ids.map((id) => rows.find((r) => r.id === id)?.label ?? id);
  const hasEdit = rows.some((r) => r.editHref || r.editDisabled);
  const hasRowActions = hasEdit || Boolean(rowDelete);
  const colCount = columns.length + 1 + (canSelect ? 1 : 0) + (hasRowActions ? 1 : 0);
  const deleteReason = (r: Row): string | undefined => {
    if (!rowDelete) return undefined;
    if (!action) return deleteDenied ?? `Your role can't ${rowDelete.label.toLowerCase()} ${pluralNoun(noun, 2)}. Ask an administrator.`;
    if (r.actionable === false || r.deletable === false) return r.deleteDisabled ?? `${rowDelete.label} isn't available for this ${noun}.`;
    return r.deleteDisabled;
  };
  // The action column stays pinned to the right edge when the table scrolls sideways on small screens.
  const stickyCell = (sel: boolean) => cx("sticky right-0 shadow-[-10px_0_10px_-10px_rgba(29,26,22,0.18)]", sel ? "bg-[#fffbec]" : "bg-white group-hover/row:bg-[#fffaf2]");

  return (
    <div>
      {canSelect && count > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-charcoal px-3 py-2 text-sm text-cream shadow-lg lg:top-3" role="region" aria-label="Bulk actions">
          <span className="font-semibold" aria-live="polite">{count} selected{allMatching ? " (all matching)" : ""}</span>
          {pageAll && !allMatching && info.total > selectableRows.length && (
            <button type="button" className="rounded-full px-2 py-1 text-yolk underline-offset-2 hover:underline" onClick={() => setAllMatching(true)}>
              Select all {info.total} matching
            </button>
          )}
          <span className="flex-1" />
          {bulk.map((b) => (
            <button key={b.op} type="button" onClick={() => setDialog({ op: b, ids: [...selected], all: allMatching })}
              className={cx("rounded-full px-3 py-1.5 font-semibold", b.tone === "danger" ? "bg-danger text-white hover:brightness-110" : "bg-white/12 hover:bg-white/20")}>
              {b.label}
            </button>
          ))}
          <button type="button" className="rounded-full px-3 py-1.5 text-cream/80 hover:bg-white/10" onClick={() => { setSelected(new Set()); setAllMatching(false); }}>Clear</button>
        </div>
      )}
      <div className={cx("table-wrap relative -mx-4 overflow-x-auto transition-opacity sm:mx-0", pending && "opacity-60")} aria-busy={pending}
        role="region" tabIndex={0} aria-label={`Table of ${pluralNoun(noun, 2)}`}>
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs tracking-wide text-muted uppercase">
              {canSelect && (
                <th scope="col" className="w-10 px-3 py-2">
                  <input ref={headerBox} type="checkbox" checked={pageAll} onChange={togglePage} disabled={selectableRows.length === 0}
                    aria-label={pageAll ? "Deselect all on this page" : "Select all on this page"} className="size-4 accent-leaf" />
                </th>
              )}
              <th scope="col" className="w-12 px-3 py-2 font-semibold">#</th>
              {columns.map((c, i) => (
                <th key={i} scope="col" className={cx("px-3 py-2 font-semibold", c.className)}
                  aria-sort={c.sort && sort === c.sort ? (dir === "asc" ? "ascending" : "descending") : undefined}>
                  {c.sort ? (
                    <button type="button" className="inline-flex items-center gap-1 uppercase hover:text-ink"
                      onClick={() => navigate({ sort: c.sort, dir: sort === c.sort && dir === "desc" ? "asc" : "desc" })}>
                      {c.label}<span aria-hidden className={cx("text-[0.65rem]", sort !== c.sort && "opacity-30")}>{sort === c.sort && dir === "asc" ? "▲" : "▼"}</span>
                    </button>
                  ) : c.label}
                </th>
              ))}
              {hasRowActions && <th scope="col" className={cx("w-[6.25rem] px-2 py-2 text-right font-semibold", stickyCell(false))}>Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {rows.map((r, i) => {
              const isSel = allMatching ? r.actionable !== false : selected.has(r.id);
              return (
                <tr key={r.id} className={cx("group/row transition-colors hover:bg-cream/60", isSel && "bg-yolk/10", r.muted && "text-muted")}>
                  {canSelect && (
                    <td className="px-3 py-2.5 align-top">
                      {r.actionable !== false && (
                        <input type="checkbox" checked={isSel} onChange={() => toggle(r.id)} aria-label={`Select ${r.label}`} className="mt-0.5 size-4 accent-leaf" />
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2.5 align-top text-xs text-muted tabular-nums">{info.from + i}</td>
                  {r.cells.map((c, j) => <td key={j} className={cx("px-3 py-2.5 align-top", columns[j]?.className)}>{c}</td>)}
                  {hasRowActions && (
                    <td className={cx("px-2 py-1 text-right align-top whitespace-nowrap", stickyCell(isSel))}>
                      <span className="inline-flex gap-1">
                        {hasEdit && (
                          <RowAction label={`${editLabel} ${r.label}`} tip={editLabel} tone="edit" href={r.editHref}
                            disabled={r.editHref ? undefined : (r.editDisabled ?? `This ${noun} can't be edited.`)}>
                            {editLabel === "Edit" ? <EditSvg /> : <OpenSvg />}
                          </RowAction>
                        )}
                        {rowDelete && (
                          <RowAction label={`${rowDelete.label} ${r.label}`} tip={rowDelete.label} tone="danger" disabled={deleteReason(r)}
                            onClick={() => setDialog({ op: rowDelete, ids: [r.id], all: false })}>
                            <BinSvg />
                          </RowAction>
                        )}
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={colCount} className="px-3 py-10 text-center text-sm text-muted">{empty ?? `No ${pluralNoun(noun, 2)} found.`}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination info={info} noun={noun} />
      <ConfirmDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        onConfirm={run}
        options={dialog ? {
          ...dialog.op.confirm,
          tone: dialog.op.tone ?? dialog.op.confirm.tone,
          items: dialog.all ? [] : labels(dialog.ids),
          count: dialog.all ? info.total : dialog.ids.length,
          description: <>{dialog.op.confirm.description}{dialog.all && <p className="mt-2 font-semibold text-ink">This applies to every record matching the current search and filters — not just this page.</p>}</>,
        } : null}
      />
    </div>
  );
}
