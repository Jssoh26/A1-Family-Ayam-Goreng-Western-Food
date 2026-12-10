import Link from "next/link";
import { CopyCode } from "@/components/site/CopyCode";
import { SectionHeading } from "@/components/site/SectionHeading";
import { button } from "@/components/ui/styles";
import { formatSGD } from "@/lib/money";
import { getPublicPromotions, type PublicPromotion } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Promotions & Vouchers",
  description: "Current A1 Family promotions and voucher codes. Show your code at the participating stall to redeem.",
  path: "/promotions",
});

const sgDate = (iso: string) =>
  new Intl.DateTimeFormat("en-SG", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Singapore" }).format(new Date(iso));

function headline(p: PublicPromotion) {
  if (p.discountType === "percentage") return `${Number(p.discountValue)}% off`;
  if (p.discountType === "fixed_amount") return `${formatSGD(p.discountValue)} off`;
  return `Free ${p.freeItemName ?? "item"}`;
}

export default async function PromotionsPage() {
  const promos = await getPublicPromotions();
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <SectionHeading eyebrow="Promotions" title="Vouchers & special offers">
        Show your voucher code at a participating stall before paying. Our staff will check and apply it. Vouchers can&apos;t be used
        online — we don&apos;t take online orders or payments.
      </SectionHeading>

      {promos.length === 0 ? (
        <div className="mt-10 max-w-xl rounded-2xl border border-line bg-paper p-6">
          <p className="font-semibold">There are no promotions running right now.</p>
          <p className="mt-2 text-muted">Check back soon, or follow us on social media for announcements.</p>
          <Link href="/menu" className={button("primary", "md", "mt-5")}>Browse the menu</Link>
        </div>
      ) : (
        <ul className="mt-10 grid gap-6 md:grid-cols-2">
          {promos.map((p) => (
            <li key={p.id} className="flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]">
              <div className="bg-charcoal px-6 py-5 text-cream">
                <p className="font-display text-3xl font-bold text-yolk">{headline(p)}</p>
                <h2 className="mt-1 text-lg font-semibold">{p.name}</h2>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-6">
                {p.description && <p className="text-ink">{p.description}</p>}
                <CopyCode code={p.code} promotionId={p.id} />
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <dt className="font-semibold text-muted">Valid</dt><dd>{sgDate(p.startsAt)} – {sgDate(p.endsAt)}</dd>
                  <dt className="font-semibold text-muted">Outlets</dt><dd>{p.allOutlets ? "All participating outlets" : p.outlets.join(", ") || "Selected outlets"}</dd>
                  <dt className="font-semibold text-muted">Eligible items</dt><dd>{p.allItems ? "All menu items" : [...p.categories, ...p.items].join(", ") || "Selected items"}</dd>
                  {p.minSpend && <><dt className="font-semibold text-muted">Min. spend</dt><dd>{formatSGD(p.minSpend)}</dd></>}
                  {p.maxDiscount && <><dt className="font-semibold text-muted">Max. discount</dt><dd>{formatSGD(p.maxDiscount)}</dd></>}
                  {p.perCustomerLimit && <><dt className="font-semibold text-muted">Limit</dt><dd>{p.perCustomerLimit} per customer{p.firstTimeOnly ? " (first-time only)" : ""}</dd></>}
                  {p.remaining !== null && <><dt className="font-semibold text-muted">Remaining</dt><dd>{p.remaining} vouchers left</dd></>}
                  <dt className="font-semibold text-muted">Combine?</dt><dd>{p.stackable ? "Can be combined with other promotions" : "Cannot be combined with other promotions"}</dd>
                </dl>
                <details className="rounded-xl bg-cream-deep/60 px-4 py-3 text-sm">
                  <summary className="cursor-pointer font-semibold">Terms &amp; conditions</summary>
                  <div className="mt-2 space-y-1 text-muted">
                    {p.terms && <p className="whitespace-pre-line">{p.terms}</p>}
                    <p>Valid only during the period and at the outlets stated. Not transferable and not exchangeable for cash. Staff must validate the code before payment. A1 Family may correct or cancel redemptions made in error.</p>
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-14 rounded-2xl bg-cream-deep p-6 sm:p-8" aria-labelledby="how">
        <h2 id="how" className="font-display text-2xl font-bold">How to redeem</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-4">
          {["Pick a promotion and copy or screenshot the code.", "Visit a participating stall during the promotion period.", "Show the code to our staff before you pay.", "Staff validate it and apply your discount."].map((s, i) => (
            <li key={i} className="rounded-xl bg-paper p-4 text-sm"><span className="font-display text-2xl font-bold text-chili">{i + 1}</span><p className="mt-1">{s}</p></li>
          ))}
        </ol>
      </section>
    </div>
  );
}
