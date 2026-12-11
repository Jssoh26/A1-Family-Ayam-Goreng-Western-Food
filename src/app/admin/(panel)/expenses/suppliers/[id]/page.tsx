import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { SupplierForm } from "@/components/admin/ReferenceForms";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveSupplierAction } from "../../actions";

export const metadata = { title: "Edit supplier" };

export default async function EditSupplier({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("expenses.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [row] = await db()`select * from app.suppliers where id = ${id}`;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={`Edit “${row.name}”`} back={{ href: "/admin/expenses/suppliers", label: "Suppliers" }} />
      <Panel><SupplierForm action={saveSupplierAction} row={row} /></Panel>
    </>
  );
}
