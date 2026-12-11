import { redirect } from "next/navigation";

// The create form now lives on the expenses list ("Add expense"). Keep this address working for bookmarks.
export default function NewExpense() {
  redirect("/admin/expenses?create=1");
}
