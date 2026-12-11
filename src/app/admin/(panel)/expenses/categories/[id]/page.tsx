import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { ExpenseCategoryForm } from "@/components/admin/ReferenceForms";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveCategoryAction } from "../../actions";

export const metadata = { title: "Edit expense category" };

export default async function EditExpenseCategory({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("expenses.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [row] = await db()`select c.*, (select count(*) from app.expenses e where e.category_id = c.id)::int as used from app.expense_categories c where id = ${id}`;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={`Edit “${row.name}”`} back={{ href: "/admin/expenses/categories", label: "Expense categories" }} />
      <Panel><ExpenseCategoryForm action={saveCategoryAction} row={row} /></Panel>
    </>
  );
}
