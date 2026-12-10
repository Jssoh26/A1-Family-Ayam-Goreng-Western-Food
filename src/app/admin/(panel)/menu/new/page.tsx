import { MenuItemForm } from "@/components/admin/MenuItemForm";
import { PageHeader, Panel } from "@/components/admin/Page";
import { requirePage } from "@/lib/auth/guard";
import { menuCategoryOptions } from "@/lib/menu-admin";
import { createMenuItemAction } from "../actions";

export const metadata = { title: "Add menu item" };

export default async function NewMenuItem() {
  await requirePage("menu.manage");
  return (
    <>
      <PageHeader title="Add menu item" back={{ href: "/admin/menu", label: "Menu" }} description="Photos can be added after the item is created." />
      <Panel><MenuItemForm action={createMenuItemAction} categories={await menuCategoryOptions()} isNew /></Panel>
    </>
  );
}
