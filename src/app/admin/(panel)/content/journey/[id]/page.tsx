import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { JourneyForm } from "@/components/admin/JourneyPressForms";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveTimelineAction } from "../../actions";

export const metadata = { title: "Edit journey entry" };

export default async function EditJourney({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("content.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [row] = await db()`select * from app.timeline_entries where id = ${id}`;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={`Edit “${row.title}”`} back={{ href: "/admin/content/journey", label: "Our Journey" }} />
      <Panel><JourneyForm action={saveTimelineAction} row={row} /></Panel>
    </>
  );
}
