import { PageHeader, Panel, Table, td } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { kindLabel } from "@/lib/expense-options";
import { saveCategoryAction, saveSupplierAction, toggleCategoryAction } from "../actions";

export const metadata = { title: "Expense categories & suppliers" };

export default async function CategoriesPage() {
  await requirePage("expenses.manage");
  const [cats, sups] = await Promise.all([
    db()`select id, name, kind, description, is_system, is_active from app.expense_categories order by display_order, name`,
    db()`select id, name, contact, phone, email from app.suppliers order by name`,
  ]);
  return (
    <>
      <PageHeader title="Categories & suppliers" back={{ href: "/admin/expenses", label: "Expenses" }}
        description="The category type decides how an expense affects profit: direct costs (ingredients, packaging) relate to cost of goods; operating expenses reduce net profit; capital purchases are tracked but excluded from profit." />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Panel title="Categories">
          <Table head={["Name", "Type", "Status", ""]}>
            {cats.map((c) => (
              <tr key={c.id as string}>
                <td className={td}>{c.name as string}{c.description ? <span className="block text-xs text-muted">{c.description as string}</span> : null}</td>
                <td className={td}>{kindLabel(c.kind as string)}</td>
                <td className={td}>{c.is_active ? <Badge tone="green">active</Badge> : <Badge>hidden</Badge>}{c.is_system ? <Badge className="ml-1">built-in</Badge> : null}</td>
                <td className={td}>
                  <ActionForm action={toggleCategoryAction} hideSubmit className="space-y-0">
                    <input type="hidden" name="id" value={c.id as string} />
                    <button className="text-sm font-semibold text-leaf-deep hover:underline">{c.is_active ? "Hide" : "Re-activate"}</button>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Add a custom category">
          <ActionForm action={saveCategoryAction} submitLabel="Add category" resetOnSuccess>
            <Field label="Name" name="name" required maxLength={60} />
            <Select label="Type" name="kind" options={[{ value: "operating", label: "Operating expense" }, { value: "direct_cost", label: "Direct cost (ingredients, packaging)" }, { value: "capital", label: "Equipment / capital" }]} />
            <TextArea label="Description" name="description" maxLength={300} rows={2} />
          </ActionForm>
        </Panel>
        <Panel title="Suppliers">
          {sups.length === 0 ? <p className="text-sm text-muted">No suppliers yet.</p> : (
            <Table head={["Name", "Contact", "Phone", "Email"]}>
              {sups.map((x) => (
                <tr key={x.id as string}><td className={td}>{x.name as string}</td><td className={td}>{(x.contact as string) ?? "—"}</td><td className={td}>{(x.phone as string) ?? "—"}</td><td className={td}>{(x.email as string) ?? "—"}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title="Add a supplier">
          <ActionForm action={saveSupplierAction} submitLabel="Add supplier" resetOnSuccess>
            <Field label="Name" name="name" required maxLength={120} />
            <Field label="Contact person" name="contact" maxLength={120} />
            <Field label="Phone" name="phone" maxLength={40} />
            <Field label="Email" name="email" type="email" maxLength={254} />
            <TextArea label="Notes" name="notes" maxLength={500} rows={2} />
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
