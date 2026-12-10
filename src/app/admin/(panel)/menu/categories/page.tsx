import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { saveMenuCategoryAction } from "../actions";

export const metadata = { title: "Menu categories" };

export default async function MenuCategories() {
  await requirePage("menu.manage");
  const cats = await db()`select c.*, (select count(*) from app.menu_items m where m.category_id = c.id)::int as n from app.menu_categories c order by display_order, name`;
  return (
    <>
      <PageHeader title="Menu categories" back={{ href: "/admin/menu", label: "Menu" }} description="Hidden categories don't appear on the website. Categories with items can't be deleted, only hidden." />
      <div className="grid gap-4 lg:grid-cols-2">
        {cats.map((c) => (
          <Panel key={c.id as string} title={`${c.name} · ${c.n} item(s)`}>
            <ActionForm action={saveMenuCategoryAction} submitLabel="Save">
              <input type="hidden" name="id" value={c.id as string} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" name="name" required maxLength={60} defaultValue={c.name as string} />
                <Field label="Chinese name" name="name_zh" maxLength={60} defaultValue={(c.name_zh as string) ?? ""} />
                <Field label="Description" name="description" maxLength={300} defaultValue={(c.description as string) ?? ""} className="sm:col-span-2" />
                <Field label="Display order" name="display_order" type="number" min={0} max={999} defaultValue={String(c.display_order)} />
                <Checkbox label="Shown on website" name="is_active" defaultChecked={c.is_active as boolean} className="self-end" />
              </div>
            </ActionForm>
          </Panel>
        ))}
        <Panel title="Add category">
          <ActionForm action={saveMenuCategoryAction} submitLabel="Add category" resetOnSuccess>
            <Field label="Name" name="name" required maxLength={60} />
            <Field label="Chinese name" name="name_zh" maxLength={60} />
            <Field label="Description" name="description" maxLength={300} />
            <Field label="Display order" name="display_order" type="number" min={0} max={999} defaultValue="50" />
            <Checkbox label="Shown on website" name="is_active" defaultChecked />
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
