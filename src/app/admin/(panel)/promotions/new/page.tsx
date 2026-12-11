import { redirect } from "next/navigation";

// The create form now lives on the promotions list ("New promotion"). Keep this address working for bookmarks.
export default function NewPromotion() {
  redirect("/admin/promotions?create=1");
}
