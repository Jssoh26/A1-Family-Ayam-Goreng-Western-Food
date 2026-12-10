import { PageHeader, Panel } from "@/components/admin/Page";
import { RedeemForm } from "@/components/admin/RedeemForm";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions } from "@/lib/admin-query";
import { redeemAction } from "../actions";

export const metadata = { title: "Redeem a code" };
export default async function RedeemPage() {
  await requirePage("promotions.redeem");
  const outlets = await outletOptions();
  return (
    <>
      <PageHeader title="Redeem a code" back={{ href: "/admin/promotions", label: "Promotions" }}
        description="Check the customer's code first, then confirm. Limits are enforced on the server, so a code can't be over-redeemed even from two devices at once." />
      <Panel className="max-w-2xl"><RedeemForm action={redeemAction} outlets={outlets} /></Panel>
    </>
  );
}
