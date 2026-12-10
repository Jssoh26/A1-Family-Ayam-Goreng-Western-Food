import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { StatusBadge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Field";
import { audit } from "@/lib/audit";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { enquiryStatusAction } from "../actions";

export const metadata = { title: "Enquiry" };

export default async function EnquiryDetail({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePage("enquiries.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [e] = await db()`select e.*, o.name as outlet, u.full_name as handler from app.customer_enquiries e
                           left join app.outlets o on o.id = e.outlet_id left join app.users u on u.id = e.handled_by where e.id = ${id}`;
  if (!e) notFound();
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "enquiries.view", resourceType: "enquiry", resourceId: id }); // personal-data access log
  return (
    <>
      <PageHeader title={`Enquiry from ${e.name}`} back={{ href: "/admin/enquiries", label: "Enquiries" }} description={<StatusBadge status={e.status as string} />} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">Email</dt><dd><a className="text-leaf-deep underline" href={`mailto:${e.email}`}>{e.email as string}</a></dd></div>
            <div><dt className="text-muted">Phone</dt><dd>{(e.phone as string) ?? "—"}</dd></div>
            <div><dt className="text-muted">Topic</dt><dd>{e.topic as string}</dd></div>
            <div><dt className="text-muted">Outlet</dt><dd>{(e.outlet as string) ?? "—"}</dd></div>
            <div><dt className="text-muted">Received</dt><dd>{fmtDateTime(e.created_at as Date)}</dd></div>
            <div><dt className="text-muted">Consent given</dt><dd>{fmtDateTime(e.consent_at as Date)}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted">Message</dt><dd className="mt-1 rounded-xl bg-cream p-3 whitespace-pre-wrap">{e.message as string}</dd></div>
            {e.handler ? <div className="sm:col-span-2 text-muted">Last handled by {e.handler as string} · {fmtDateTime(e.handled_at as Date)}</div> : null}
          </dl>
        </Panel>
        {s.permissions.has("enquiries.manage") && (
          <Panel title="Update status">
            <ActionForm action={enquiryStatusAction} submitLabel="Update">
              <input type="hidden" name="id" value={id} />
              <Select label="Status" name="status" defaultValue={e.status as string} options={[{ value: "new", label: "New" }, { value: "in_progress", label: "In progress" }, { value: "closed", label: "Closed" }, { value: "spam", label: "Spam" }]} />
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
