import { notFound } from "next/navigation";
import { OutletForm } from "@/components/admin/OutletForm";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { StatusBadge } from "@/components/ui/Badge";
import { Checkbox, Field } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { to12h } from "@/lib/hours";
import { deleteHourExceptionAction, saveHourExceptionAction, saveOutletAction } from "../actions";

export const metadata = { title: "Edit outlet" };
export default async function EditOutlet({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("outlets.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sql = db();
  const [[o], exceptions] = await Promise.all([
    sql`select *, closed_until::text as closed_until from app.outlets where id = ${id}`,
    sql`select id, on_date::text as on_date, is_closed, open_time, close_time, note from app.outlet_hour_exceptions
         where outlet_id = ${id} and on_date >= (now() at time zone 'Asia/Singapore')::date - 30 order by on_date`,
  ]);
  if (!o) notFound();
  return (
    <>
      <PageHeader title={o.name as string} back={{ href: "/admin/outlets", label: "Outlets" }} description={<StatusBadge status={o.status as string} />} />
      <Panel className="mb-6"><OutletForm action={saveOutletAction} outlet={o} /></Panel>
      <Panel title="Changed hours (public holidays, special occasions)">
        <p className="mb-4 text-sm text-muted">Each entry replaces the usual hours for that date only. They show on the website from 60 days before.</p>
        {exceptions.length > 0 && (
          <div className="mb-6">
            <Table head={["Date", "Hours", "Note", ""]}>
              {exceptions.map((e) => (
                <tr key={e.id as string}>
                  <td className={td}>{e.on_date as string}</td>
                  <td className={td}>{e.is_closed ? "Closed" : `${to12h(e.open_time as string)} – ${to12h(e.close_time as string)}`}</td>
                  <td className={td}>{(e.note as string) ?? "—"}</td>
                  <td className={td}>
                    <ActionForm action={deleteHourExceptionAction} hideSubmit className="space-y-0" confirm={{ title: `Remove the change for ${e.on_date}?`, description: "The usual hours will apply that day.", confirmLabel: "Remove", tone: "danger" }}>
                      <input type="hidden" name="id" value={e.id as string} />
                      <button className="text-xs font-semibold text-danger hover:underline">Remove</button>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        )}
        <ActionForm action={saveHourExceptionAction} submitLabel="Save changed hours" resetOnSuccess>
          <input type="hidden" name="outlet_id" value={id} />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Date" name="on_date" type="date" required />
            <Field label="Opens" name="open_time" type="time" hint="Leave empty if closed" />
            <Field label="Closes" name="close_time" type="time" />
            <Checkbox label="Closed all day" name="is_closed" defaultChecked className="self-center" />
            <Field label="Note shown on the website (optional)" name="note" maxLength={160} placeholder="e.g. Chinese New Year" className="sm:col-span-4" />
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
