import { redirect } from "next/navigation";

// The create form now lives on the menu list ("New menu item"). Keep this address working for bookmarks.
export default function NewMenuItem() {
  redirect("/admin/menu?create=1");
}
