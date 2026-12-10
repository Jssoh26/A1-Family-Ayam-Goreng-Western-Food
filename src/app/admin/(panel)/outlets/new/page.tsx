import { OutletForm } from "@/components/admin/OutletForm";
import { PageHeader, Panel } from "@/components/admin/Page";
import { requirePage } from "@/lib/auth/guard";
import { saveOutletAction } from "../actions";

export const metadata = { title: "Add outlet" };
export default async function NewOutlet() {
  await requirePage("outlets.manage");
  return (<><PageHeader title="Add outlet" back={{ href: "/admin/outlets", label: "Outlets" }} /><Panel><OutletForm action={saveOutletAction} /></Panel></>);
}
