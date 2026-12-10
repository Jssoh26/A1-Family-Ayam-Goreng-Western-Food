import { PageHeader, Panel } from "@/components/admin/Page";
import { PromotionForm } from "@/components/admin/PromotionForm";
import { requirePage } from "@/lib/auth/guard";
import { toSgLocalInput } from "@/lib/format";
import { promoFormOptions } from "@/lib/promo-admin";
import { generatePromoCode } from "@/lib/promotions-calc";
import { savePromotionAction } from "../actions";

export const metadata = { title: "New promotion" };
export default async function NewPromotion() {
  await requirePage("promotions.manage");
  const opts = await promoFormOptions();
  const now = new Date();
  return (
    <>
      <PageHeader title="New promotion" back={{ href: "/admin/promotions", label: "Promotions" }} description="New promotions start as drafts. Activate when ready." />
      <Panel><PromotionForm action={savePromotionAction} {...opts}
        d={{ code: generatePromoCode(8), starts_at: toSgLocalInput(now), ends_at: toSgLocalInput(new Date(now.getTime() + 30 * 86400_000)) }} /></Panel>
    </>
  );
}
