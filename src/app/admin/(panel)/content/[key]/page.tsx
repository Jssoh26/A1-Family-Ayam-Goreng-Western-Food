import { notFound } from "next/navigation";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { CONTENT_KEYS, CONTENT_LABELS, CONTENT_SCHEMAS, type ContentKey } from "@/lib/content";
import { CONTENT_FIELDS, type FieldDef } from "@/lib/content-fields";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { discardDraftAction, publishAction, revertAction, saveDraftAction } from "../actions";

export const metadata = { title: "Edit content" };

function valueFor(f: FieldDef, data: Record<string, unknown> | null): string {
  const v = data?.[f.name];
  if (Array.isArray(v)) return v.join(f.kind === "paragraphs" ? "\n\n" : "\n");
  return v === null || v === undefined ? "" : String(v);
}

function Preview({ fields, data }: { fields: FieldDef[]; data: Record<string, unknown> | null }) {
  if (!data) return <p className="text-sm text-muted">Nothing to show.</p>;
  return (
    <div className="space-y-3 rounded-2xl bg-cream p-4">
      {fields.map((f) => {
        const v = data[f.name];
        return (
          <div key={f.name}>
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">{f.label}</p>
            {Array.isArray(v) ? (v.length ? v.map((p, i) => <p key={i} className="mt-1 text-sm">{String(p)}</p>) : <p className="text-sm text-muted">—</p>)
              : typeof v === "boolean" ? <p className="text-sm">{v ? "Yes" : "No"}</p>
              : f.name === "headline" || f.name === "motto" || f.name === "title" ? <p className="font-display text-2xl font-bold text-charcoal">{String(v ?? "")}</p>
              : <p className="text-sm whitespace-pre-wrap">{v ? String(v) : "—"}</p>}
          </div>
        );
      })}
    </div>
  );
}

export default async function EditContent({ params }: { params: Promise<{ key: string }> }) {
  await requirePage("content.manage");
  const { key: raw } = await params;
  const key = decodeURIComponent(raw) as ContentKey;
  if (!CONTENT_KEYS.includes(key)) notFound();
  const sql = db();
  const [entry] = await sql`select * from app.content_entries where key = ${key}`;
  const versions = await sql`select v.*, u.full_name from app.content_versions v left join app.users u on u.id = v.published_by where entry_key = ${key} order by version_no desc`;
  const published = versions.find((v) => v.version_no === entry?.published_version);
  const draft = (entry?.draft as Record<string, unknown> | null) ?? null;
  const editing = draft ?? (published?.data as Record<string, unknown> | undefined) ?? null;
  const fields = CONTENT_FIELDS[key];
  const draftValid = draft ? CONTENT_SCHEMAS[key].safeParse(draft).success : false;
  return (
    <>
      <PageHeader title={CONTENT_LABELS[key]} back={{ href: "/admin/content", label: "Content" }}
        description={<>{published ? `Live: version ${published.version_no}` : "Not published yet"}{draft ? <> · <Badge tone="blue">unpublished draft</Badge></> : null}</>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="1. Edit draft">
          <ActionForm action={saveDraftAction} submitLabel="Save draft">
            <input type="hidden" name="key" value={key} />
            {fields.map((f) =>
              f.kind === "bool" ? <Checkbox key={f.name} label={f.label} name={f.name} defaultChecked={Boolean(editing?.[f.name])} />
              : f.kind === "text" || f.kind === "nullableText" ? <Field key={f.name} label={f.label} name={f.name} maxLength={f.max} defaultValue={valueFor(f, editing)} hint={f.hint} />
              : <TextArea key={f.name} label={f.label} name={f.name} maxLength={f.max ? f.max : undefined} rows={f.kind === "paragraphs" ? 10 : 4} defaultValue={valueFor(f, editing)} hint={f.hint} />,
            )}
          </ActionForm>
        </Panel>
        <div className="space-y-6">
          <Panel title="2. Preview draft">
            <Preview fields={fields} data={draft} />
            {draft && (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <ActionForm action={publishAction} submitLabel="3. Publish draft" confirm="Publish this draft to the live website?" className="flex flex-1 items-end gap-2 space-y-0">
                  <input type="hidden" name="key" value={key} />
                  <Field label="Note (optional)" name="note" maxLength={200} className="flex-1" />
                </ActionForm>
                <ActionForm action={discardDraftAction} submitLabel="Discard draft" submitVariant="ghost" confirm="Discard the draft?" className="space-y-0">
                  <input type="hidden" name="key" value={key} />
                </ActionForm>
              </div>
            )}
            {draft && !draftValid && <p className="mt-2 text-sm text-danger">This draft no longer matches the required format — re-save it before publishing.</p>}
          </Panel>
          <Panel title="Currently live">
            <Preview fields={fields} data={(published?.data as Record<string, unknown>) ?? null} />
          </Panel>
        </div>
      </div>
      <Panel className="mt-6" title="Version history">
        {versions.length === 0 ? <p className="text-sm text-muted">No versions yet.</p> : (
          <Table head={["Version", "Published", "By", "Note", ""]}>
            {versions.map((v) => (
              <tr key={v.id as string}>
                <td className={td}>v{v.version_no as number} {v.version_no === entry?.published_version && <Badge tone="green">live</Badge>}</td>
                <td className={td}>{fmtDateTime(v.published_at as Date)}</td><td className={td}>{(v.full_name as string) ?? "System (initial import)"}</td>
                <td className={td}>{(v.note as string) ?? "—"}</td>
                <td className={td}>{v.version_no !== entry?.published_version && (
                  <ActionForm action={revertAction} hideSubmit className="space-y-0" confirm={`Make version ${v.version_no} live again? This creates a new version; nothing is deleted.`}>
                    <input type="hidden" name="key" value={key} /><input type="hidden" name="version" value={String(v.version_no)} />
                    <button className="text-sm font-semibold text-leaf-deep hover:underline">Revert to this</button>
                  </ActionForm>
                )}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
