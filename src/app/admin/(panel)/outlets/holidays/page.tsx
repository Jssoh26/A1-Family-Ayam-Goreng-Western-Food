import Link from "next/link";
import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Field } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { deletePublicHolidayAction, savePublicHolidayAction } from "../actions";

export const metadata = { title: "Public holidays" };

const MOM_URL = "https://www.mom.gov.sg/employment-practices/public-holidays";

export default async function PublicHolidaysPage() {
  await requirePage("outlets.manage");
  const sql = db();
  const rows = await sql`select on_date::text as on_date, to_char(on_date, 'Dy') as dow, name from app.public_holidays
                          where on_date >= (now() at time zone 'Asia/Singapore')::date - 7 order by on_date`;
  return (
    <>
      <PageHeader title="Public holidays" back={{ href: "/admin/outlets", label: "Outlets" }}
        description="On these dates the website shows “Hours may differ” for each outlet, unless you have entered that outlet's hours for the day on its outlet page." />
      <Panel title="Upcoming holidays" className="mb-6">
        {rows.length === 0 ? (
          <p className="text-sm text-muted">No holidays entered yet. Add them below from the official list.</p>
        ) : (
          <Table head={["Date", "Holiday", ""]}>
            {rows.map((h) => (
              <tr key={h.on_date as string}>
                <td className={td}>{h.on_date as string} <span className="text-muted">({h.dow as string})</span></td>
                <td className={td}>{h.name as string}</td>
                <td className={`${td} text-right`}>
                  <ActionForm action={deletePublicHolidayAction} hideSubmit className="space-y-0" confirm={{ title: `Remove ${h.name} (${h.on_date})?`, description: "The website will show the usual hours on that date.", confirmLabel: "Remove", tone: "danger" }}>
                    <input type="hidden" name="on_date" value={h.on_date as string} />
                    <button className="text-xs font-semibold text-danger hover:underline">Remove</button>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title="Add a holiday">
        <p className="mb-4 text-sm text-muted">
          Copy dates from the Ministry of Manpower&apos;s{" "}
          <a className="font-semibold text-leaf-deep underline" href={MOM_URL} target="_blank" rel="noopener noreferrer">official public holiday list</a>.
          When a holiday falls on a Sunday, the Monday after is also a holiday: add it too. Saving an existing date renames it.
          To set an outlet&apos;s actual hours for a holiday, use “Changed hours” on that <Link className="font-semibold text-leaf-deep underline" href="/admin/outlets">outlet&apos;s page</Link>.
        </p>
        <ActionForm action={savePublicHolidayAction} submitLabel="Save holiday" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
            <Field label="Date" name="on_date" type="date" required />
            <Field label="Holiday name" name="name" required minLength={2} maxLength={80} placeholder="e.g. Hari Raya Puasa" />
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
