import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { PressForm } from "@/components/admin/JourneyPressForms";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveMediaAction } from "../../actions";

export const metadata = { title: "Edit feature" };

export default async function EditPress({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("content.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [row] = await db()`select *, published_on::text as published_on from app.media_features where id = ${id}`;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={`Edit “${row.publication}”`} back={{ href: "/admin/content/press", label: "Featured in" }} />
      <Panel><PressForm action={saveMediaAction} row={row} /></Panel>
    </>
  );
}
