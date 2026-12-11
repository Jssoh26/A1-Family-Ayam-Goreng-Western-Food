import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckAll } from "@/components/admin/CheckAll";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { TextArea } from "@/components/ui/Field";
import { input } from "@/components/ui/styles";
import { isUuid } from "@/lib/admin-query";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { normalizeName } from "@/lib/menu-diff";
import { formatSGD } from "@/lib/money";
import { applyMenuImportAction, rejectMenuImportAction, rerunMenuImportAction } from "../actions";

export const metadata = { title: "Review menu import" };
export const maxDuration = 180;

type Line = Record<string, unknown> & { id: string; kind: "new" | "updated" | "unchanged" | "removed" };

const GROUPS = [
  { kind: "updated", title: "Price or availability changed", help: "Ticked lines set this outlet's price (or make the dish available here again). Other outlets and past sales are not affected." },
  { kind: "new", title: "New dishes", help: "Ticked lines create draft menu items that need verification. They appear on the website only after you publish them." },
  { kind: "removed", title: "Not in the screenshot", help: "Ticked lines mark the dish unavailable at this outlet only. Nothing is deleted. Leave unticked if the screenshot just didn't capture it." },
] as const;

const conf = (c: unknown) => (c === null || c === undefined ? null : Number(c));

export default async function MenuImportReview({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("menu.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [imp] = await sql`select i.*, o.name as outlet, u.full_name as uploader, r.full_name as reviewer
                            from app.menu_imports i join app.outlets o on o.id = i.outlet_id
                            left join app.users u on u.id = i.created_by left join app.users r on r.id = i.reviewed_by where i.id = ${id}`;
  if (!imp) notFound();
  const [lines, cats] = await Promise.all([
    sql`select l.*, m.name as item_name, m.slug as item_slug, m.price::text as base_price from app.menu_import_lines l
          left join app.menu_items m on m.id = l.menu_item_id where l.import_id = ${id} order by l.line_no` as unknown as Promise<Line[]>,
    sql`select id, name from app.menu_categories order by is_active desc, display_order, name`,
  ]);
  const catFor = (name: unknown) => cats.find((c) => typeof name === "string" && normalizeName(c.name as string) === normalizeName(name))?.id as string | undefined;
  const open = imp.status === "needs_review";
  const issues = (imp.issues ?? []) as string[];
  const unchanged = lines.filter((l) => l.kind === "unchanged");

  return (
    <>
      <PageHeader title={`Menu import · ${imp.outlet}`} back={{ href: "/admin/menu/import", label: "Menu imports" }}
        description={<><StatusBadge status={imp.status as string} /> Uploaded {fmtDateTime(imp.created_at as Date)}{imp.uploader ? ` by ${imp.uploader}` : ""}
          {imp.overall_confidence != null && <> · AI confidence {Math.round(Number(imp.overall_confidence) * 100)}%</>}
          {imp.reviewed_at && <> · {imp.status === "applied" ? "Applied" : "Rejected"} {fmtDateTime(imp.reviewed_at as Date)}{imp.reviewer ? ` by ${imp.reviewer}` : ""}</>}</>} />

      <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
        <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Panel title="Screenshot">
            {imp.mime_type === "application/pdf"
              ? <a className="text-sm font-semibold text-leaf-deep underline" href={`/api/admin/menu-imports/${id}/file`} target="_blank" rel="noopener">Open the PDF</a>
              // eslint-disable-next-line @next/next/no-img-element -- private, auth-protected file; not for the image optimiser
              : <a href={`/api/admin/menu-imports/${id}/file`} target="_blank" rel="noopener"><img src={`/api/admin/menu-imports/${id}/file`} alt={`Uploaded menu screenshot for ${imp.outlet}`} className="max-h-[70vh] w-full rounded-lg object-contain ring-1 ring-line" /></a>}
          </Panel>
          {issues.length > 0 && (
            <Panel title="Things the AI flagged">
              <ul className="list-inside list-disc space-y-1 text-sm">{issues.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </Panel>
          )}
          {imp.error_message && <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{imp.error_message as string}</p>}
          {["failed", "uploaded", "needs_review"].includes(imp.status as string) && (
            <ActionForm action={rerunMenuImportAction} submitLabel="Read the screenshot again" submitVariant="outline" className="space-y-0"
              confirm={open ? { title: "Read the screenshot again?", description: "The lines below are replaced with a fresh reading.", confirmLabel: "Read again" } : undefined}>
              <input type="hidden" name="id" value={id} />
            </ActionForm>
          )}
        </div>

        <div className="space-y-6">
          {imp.status === "applied" && imp.applied_summary && (
            <p role="status" className="rounded-xl bg-leaf/10 px-4 py-3 text-sm text-leaf-deep">
              Applied. {Object.entries(imp.applied_summary as Record<string, number>).filter(([, n]) => n).map(([k, n]) => `${n} ${({ created: ["new draft item", "new draft items"], priceChanges: ["price change", "price changes"], madeAvailable: ["made available", "made available"], madeUnavailable: ["marked unavailable", "marked unavailable"] } as Record<string, [string, string]>)[k]?.[n === 1 ? 0 : 1] ?? k}`).join(", ") || "No changes."}
              {imp.review_note ? ` Note: ${imp.review_note}` : ""}
            </p>
          )}
          {imp.status === "rejected" && <p className="rounded-xl bg-cream-deep px-4 py-3 text-sm">Rejected. Nothing on the menu changed.{imp.review_note ? ` Note: ${imp.review_note}` : ""}</p>}

          <ActionForm action={applyMenuImportAction} submitLabel="Apply ticked changes" hideSubmit={!open} className="space-y-6"
            confirm={open ? { title: `Apply the ticked changes to ${imp.outlet}?`, description: "Prices change for future sales only. New dishes are created as drafts.", confirmLabel: "Apply" } : undefined}>
            <input type="hidden" name="id" value={id} />
            {GROUPS.map((g) => {
              const rows = lines.filter((l) => l.kind === g.kind);
              if (!rows.length) return null;
              return (
                <Panel key={g.kind} title={`${g.title} (${rows.length})`} actions={open ? <CheckAll group={g.kind} /> : undefined}>
                  <p className="mb-3 text-sm text-muted">{g.help}</p>
                  <ul className="divide-y divide-line">
                    {rows.map((l) => {
                      const c = conf(l.confidence);
                      const decided = l.decision !== "pending";
                      return (
                        <li key={l.id} className="grid gap-3 py-3 sm:grid-cols-[auto_1fr] sm:items-start">
                          {open && <input type="hidden" name="line" value={l.id} />}
                          {open ? (
                            <input type="checkbox" name={`accept_${l.id}`} data-group={g.kind} aria-label={`Apply: ${(l.extracted_name ?? l.item_name) as string}`} className="mt-1 size-5 accent-[var(--color-leaf-deep)]" />
                          ) : <span className="mt-0.5">{decided && <Badge tone={l.decision === "accept" ? "green" : "neutral"}>{l.decision === "accept" ? "applied" : "skipped"}</Badge>}</span>}
                          <div className="min-w-0 space-y-2">
                            <p className="text-sm">
                              {l.item_name ? <Link href={`/admin/menu/${l.menu_item_id}`} className="font-semibold underline">{l.item_name as string}</Link> : <span className="font-semibold">{l.extracted_name as string}</span>}
                              {typeof l.item_name === "string" && typeof l.extracted_name === "string" && normalizeName(l.item_name as string) !== normalizeName(l.extracted_name as string) && <span className="text-muted"> · Google: “{l.extracted_name as string}”</span>}
                              {l.extracted_category ? <span className="text-muted"> · {l.extracted_category as string}</span> : null}
                              {c !== null && c < 0.7 && <Badge tone="yellow" className="ml-2">low confidence {Math.round(c * 100)}%</Badge>}
                            </p>
                            {typeof l.note === "string" && <p className="text-xs text-muted">{l.note}</p>}
                            {g.kind === "updated" && (
                              <div className="flex flex-wrap items-end gap-3 text-sm">
                                <span>Now: <strong>{l.current_price ? formatSGD(l.current_price as string) : "no price"}</strong></span>
                                {open ? (
                                  <label className="flex items-center gap-2">New price for this outlet $
                                    <input name={`price_${l.id}`} defaultValue={(l.final_price as string | null) ?? ""} inputMode="decimal" placeholder="keep" className={`${input} w-24 py-1.5`} />
                                  </label>
                                ) : <span>→ <strong>{l.final_price ? formatSGD(l.final_price as string) : "price kept"}</strong></span>}
                              </div>
                            )}
                            {g.kind === "new" && (open ? (
                              <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_7rem]">
                                <label className="text-xs text-muted">Name<input name={`name_${l.id}`} defaultValue={(l.final_name as string | null) ?? ""} maxLength={120} className={`${input} mt-1 py-1.5`} /></label>
                                <label className="text-xs text-muted">Category
                                  <select name={`category_${l.id}`} defaultValue={catFor(l.extracted_category) ?? (cats[0]?.id as string)} className={`${input} mt-1 py-1.5`}>
                                    {cats.map((ct) => <option key={ct.id as string} value={ct.id as string}>{ct.name as string}</option>)}
                                  </select>
                                </label>
                                <label className="text-xs text-muted">Price $<input name={`price_${l.id}`} defaultValue={(l.final_price as string | null) ?? ""} inputMode="decimal" placeholder="ask at stall" className={`${input} mt-1 py-1.5`} /></label>
                              </div>
                            ) : <p className="text-sm">{l.final_price ? formatSGD(l.final_price as string) : "No price"}{l.decision === "accept" && l.menu_item_id ? <> · <Link className="underline" href={`/admin/menu/${l.menu_item_id}`}>draft item</Link></> : null}</p>)}
                            {g.kind === "removed" && <p className="text-sm">Now: {l.current_price ? formatSGD(l.current_price as string) : "no price"}</p>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              );
            })}
            {unchanged.length > 0 && (
              <details className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
                <summary className="cursor-pointer font-semibold">Unchanged ({unchanged.length})</summary>
                <ul className="mt-3 space-y-1 text-sm">
                  {unchanged.map((l) => <li key={l.id}>{(l.item_name ?? l.extracted_name) as string} · {l.current_price ? formatSGD(l.current_price as string) : "no price"}{typeof l.note === "string" ? <span className="text-xs text-muted"> · {l.note}</span> : null}</li>)}
                </ul>
              </details>
            )}
            {open && lines.length === 0 && <p className="text-sm text-muted">No dishes were found in this screenshot.</p>}
            {open && <TextArea label="Note (optional)" name="note" maxLength={500} rows={2} hint="Saved with the import and in the audit log." />}
          </ActionForm>

          {open && (
            <ActionForm action={rejectMenuImportAction} submitLabel="Reject this import" submitVariant="danger" className="space-y-0"
              confirm={{ title: "Reject this import?", description: "Nothing on the menu changes. The screenshot stays on record.", confirmLabel: "Reject", tone: "danger" }}>
              <input type="hidden" name="id" value={id} />
            </ActionForm>
          )}
        </div>
      </div>
    </>
  );
}
