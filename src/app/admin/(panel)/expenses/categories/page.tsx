import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { ExpenseCategoryForm } from "@/components/admin/ReferenceForms";
import { AdminList } from "@/components/admin/list/AdminList";
import { cells } from "@/components/admin/list/cells";
import { DataTable, type BulkOp } from "@/components/admin/list/DataTable";
import { ClearFilters, FilterSelect, SearchBox } from "@/components/admin/list/ListNav";
import { Badge } from "@/components/ui/Badge";
import { button } from "@/components/ui/styles";
import { requirePage } from "@/lib/auth/guard";
import type { SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { kindLabel } from "@/lib/expense-options";
import { PAGE_SIZE, pageInfo, redirectIfPastEnd } from "@/lib/list";
import { simpleFilters } from "@/lib/lists/simple";
import { expenseCategoryBulkAction, saveCategoryAction } from "../actions";

export const metadata = { title: "Expense categories" };

const BULK: BulkOp[] = [
  { op: "hide", label: "Hide", confirm: { title: "Hide these categories?", description: "They can't be chosen for new expenses. Past expenses keep their category.", confirmLabel: "Hide" } },
  { op: "show", label: "Show", confirm: { title: "Make these categories available again?", confirmLabel: "Show" } },
  { op: "delete", label: "Delete", tone: "danger", confirm: { title: "Delete these categories?", description: "Only unused custom categories are deleted. Built-in categories and any used by expenses are kept (hide them instead).", confirmLabel: "Delete" } },
];

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePage("expenses.manage");
  const sp = await searchParams;
  const sql = db();
  const f = simpleFilters(sql, sp, "c");
  const [{ total }] = await sql`select count(*)::int as total from app.expense_categories c where ${f.where}`;
  const info = pageInfo(total as number, f.page);
  redirectIfPastEnd(info, f.page, sp, "/admin/expenses/categories");
  const rows = await sql`select c.id, c.name, c.kind, c.description, c.is_system, c.is_active, (select count(*) from app.expenses e where e.category_id = c.id)::int as used
                           from app.expense_categories c where ${f.where} order by c.display_order, c.name limit ${PAGE_SIZE} offset ${(info.page - 1) * PAGE_SIZE}`;
  return (
    <>
      <PageHeader title="Expense categories" back={{ href: "/admin/expenses", label: "Expenses" }}
        description="The category type decides how an expense affects profit: direct costs (ingredients, packaging) relate to cost of goods; operating expenses reduce net profit; capital purchases are tracked but excluded from profit."
        actions={<Link className={button("light", "sm")} href="/admin/expenses/suppliers">Suppliers</Link>} />
      <AdminList create={{ label: "New category", title: "Add a custom category", form: <ExpenseCategoryForm action={saveCategoryAction} /> }}
        toolbar={<><SearchBox placeholder="Category name" /><FilterSelect name="state" label="Shown" options={[{ value: "active", label: "Active" }, { value: "hidden", label: "Hidden" }]} /><ClearFilters keys={["q", "state"]} /></>}>
        <DataTable noun="category" info={info} action={expenseCategoryBulkAction} bulk={BULK} rowDelete={BULK[2]}
          columns={[{ label: "Name" }, { label: "Type" }, { label: "Expenses" }, { label: "Status" }]}
          rows={rows.map((c) => ({
            id: c.id as string, label: c.name as string, editHref: `/admin/expenses/categories/${c.id}`,
            deletable: !c.is_system && (c.used as number) === 0,
            deleteDisabled: c.is_system ? "Built-in categories can't be deleted. You can hide it instead." : (c.used as number) > 0 ? "Used by expenses, so it can't be deleted. You can hide it instead." : undefined, muted: !c.is_active,
            cells: cells(
              <><Link href={`/admin/expenses/categories/${c.id}`} className="font-semibold text-leaf-deep hover:underline">{c.name as string}</Link>
                {c.description ? <span className="block text-xs text-muted">{c.description as string}</span> : null}</>,
              kindLabel(c.kind as string), String(c.used),
              <span className="flex flex-wrap gap-1">{c.is_active ? <Badge tone="green">active</Badge> : <Badge>hidden</Badge>}{c.is_system ? <Badge>built-in</Badge> : null}</span>,
            ),
          }))} />
      </AdminList>
    </>
  );
}
