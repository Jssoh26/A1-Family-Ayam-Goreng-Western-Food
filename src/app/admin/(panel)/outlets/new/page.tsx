import { redirect } from "next/navigation";

// The create form now lives on the outlets list ("New outlet"). Keep this address working for bookmarks.
export default function NewOutlet() {
  redirect("/admin/outlets?create=1");
}
