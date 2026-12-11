import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/admin/Page";
import { MenuCategoryForm } from "@/components/admin/ReferenceForms";
import { requirePage } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { saveMenuCategoryAction } from "../../actions";

export const metadata = { title: "Edit menu category" };

export default async function EditMenuCategory({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("menu.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [row] = await db()`select * from app.menu_categories where id = ${id}`;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={`Edit “${row.name}”`} back={{ href: "/admin/menu/categories", label: "Menu categories" }} />
      <Panel><MenuCategoryForm action={saveMenuCategoryAction} row={row} /></Panel>
    </>
  );
}
