import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { aiConfigured } from "@/lib/ai/extract";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { uploadMenuImportAction } from "./actions";

export const metadata = { title: "Import menu from Google" };
// Reading a screenshot with Claude can take a while.
export const maxDuration = 180;

export default async function MenuImportList() {
  await requirePage("menu.manage");
  const sql = db();
  const [outlets, imports] = await Promise.all([
    sql`select id, name from app.outlets where status <> 'archived' order by display_order, name`,
    sql`select i.id, i.status, i.created_at, i.original_filename, i.overall_confidence, o.name as outlet, u.full_name,
               (select json_object_agg(kind, n) from (select kind, count(*)::int as n from app.menu_import_lines l where l.import_id = i.id group by kind) k) as kinds
          from app.menu_imports i join app.outlets o on o.id = i.outlet_id left join app.users u on u.id = i.created_by
         order by i.created_at desc limit 30`,
  ]);
  const ai = aiConfigured();
  return (
    <>
      <PageHeader title="Import menu from Google" back={{ href: "/admin/menu", label: "Menu" }}
        description="Upload a screenshot of an outlet's menu on Google Maps (or a clear photo of the menu board). Claude reads it and lists what's new, changed or missing compared with our menu for that outlet. Nothing changes until you approve each line, and past sales always keep the prices they were sold at." />

      {!ai && (
        <Panel className="mb-6" title="Pending configuration">
          <p className="text-sm">Reading screenshots needs the <code>ANTHROPIC_API_KEY</code> server environment variable (the same key used for receipt reading). Until it&apos;s set, update prices by hand on each menu item.</p>
        </Panel>
      )}

      <Panel className="mb-6" title="New import">
        <ActionForm action={uploadMenuImportAction} submitLabel="Upload and read" resetOnSuccess className="grid gap-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
          <Select label="Outlet" name="outlet_id" required placeholder="Choose…" options={outlets.map((o) => ({ value: o.id as string, label: o.name as string }))} />
          <Field label="Screenshot" name="file" type="file" required accept="image/png,image/jpeg,application/pdf" hint="PNG, JPG or PDF, up to 10 MB. One outlet per screenshot." />
        </ActionForm>
        <p className="mt-3 text-xs text-muted">Why screenshots? Google only offers menu data through the Business Profile API to verified owners with approved API access. If that&apos;s set up later, it can replace this step; the review screen stays the same.</p>
      </Panel>

      <Panel title="Recent imports">
        <Table head={["Uploaded", "Outlet", "File", "Status", "Found", ""]}
          empty={imports.length ? null : <p className="px-3 py-6 text-sm text-muted">No imports yet.</p>}>
          {imports.map((i) => {
            const k = (i.kinds ?? {}) as Record<string, number>;
            return (
              <tr key={i.id as string}>
                <td className={td}>{fmtDateTime(i.created_at as Date)}<span className="block text-xs text-muted">{(i.full_name as string) ?? ""}</span></td>
                <td className={td}>{i.outlet as string}</td>
                <td className={`${td} max-w-48 truncate`}>{(i.original_filename as string) ?? "—"}</td>
                <td className={td}><StatusBadge status={i.status as string} /></td>
                <td className={td}>
                  <span className="flex flex-wrap gap-1">
                    {k.new ? <Badge tone="blue">{k.new} new</Badge> : null}
                    {k.updated ? <Badge tone="yellow">{k.updated} changed</Badge> : null}
                    {k.removed ? <Badge tone="red">{k.removed} missing</Badge> : null}
                    {k.unchanged ? <Badge>{k.unchanged} same</Badge> : null}
                  </span>
                </td>
                <td className={td}><Link href={`/admin/menu/import/${i.id}`} className="font-semibold text-leaf-deep underline">{i.status === "needs_review" ? "Review" : "Open"}</Link></td>
              </tr>
            );
          })}
        </Table>
      </Panel>
    </>
  );
}
