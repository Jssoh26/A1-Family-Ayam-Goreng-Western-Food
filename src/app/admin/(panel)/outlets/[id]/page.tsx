import { notFound } from "next/navigation";
import { OutletForm } from "@/components/admin/OutletForm";
import { PageHeader, Panel } from "@/components/admin/Page";
import { StatusBadge } from "@/components/ui/Badge";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveOutletAction } from "../actions";

export const metadata = { title: "Edit outlet" };
export default async function EditOutlet({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("outlets.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [o] = await db()`select * from app.outlets where id = ${id}`;
  if (!o) notFound();
  return (
    <>
      <PageHeader title={o.name as string} back={{ href: "/admin/outlets", label: "Outlets" }} description={<StatusBadge status={o.status as string} />} />
      <Panel><OutletForm action={saveOutletAction} outlet={o} /></Panel>
    </>
  );
}
