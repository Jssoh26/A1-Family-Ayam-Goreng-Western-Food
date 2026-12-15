import Link from "next/link";
import { CopyCode } from "@/components/site/CopyCode";
import { SectionHeading } from "@/components/site/SectionHeading";
import { button } from "@/components/ui/styles";
import { formatSGD } from "@/lib/money";
import { promotionsFor } from "@/lib/localize";
import type { PublicPromotion } from "@/lib/public-data";
import { fmt, type Messages } from "@/i18n/messages";
import { i18nFor, pageLocale, type LangProps } from "@/i18n/server";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: LangProps) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.promos.metaTitle, description: t.promos.metaDescription, path: "/promotions", locale });
}

function headline(p: PublicPromotion, m: Messages["promos"]) {
  if (p.discountType === "percentage") return fmt(m.percentOff, { n: Number(p.discountValue) });
  if (p.discountType === "fixed_amount") return fmt(m.amountOff, { amount: formatSGD(p.discountValue) });
  return fmt(m.free, { item: p.freeItemName ?? m.item });
}

export default async function PromotionsPage({ params }: LangProps) {
  const { t, href, intl, locale } = i18nFor(await pageLocale(params));
  const m = t.promos;
  const dtf = new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Singapore" });
  const sgDate = (iso: string) => dtf.format(new Date(iso));
  const promos = await promotionsFor(locale);
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <SectionHeading as="h1" eyebrow={m.eyebrow} title={m.title}>{m.intro}</SectionHeading>

      {promos.length === 0 ? (
        <div className="mt-10 max-w-xl rounded-2xl border border-line bg-paper p-6">
          <p className="font-semibold">{m.none}</p>
          <p className="mt-2 text-muted">{m.noneBody}</p>
          <Link href={href("/menu")} className={button("primary", "md", "mt-5")}>{m.browseMenu}</Link>
        </div>
      ) : (
        <ul className="mt-10 grid gap-6 md:grid-cols-2">
          {promos.map((p) => (
            <li key={p.id} className="flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]">
              <div className="bg-charcoal px-6 py-5 text-cream">
                <p className="font-display text-3xl font-bold text-yolk">{headline(p, m)}</p>
                <h2 className="mt-1 text-lg font-semibold">{p.name}</h2>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-6">
                {p.description && <p className="text-ink">{p.description}</p>}
                <CopyCode code={p.code} promotionId={p.id} />
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <dt className="font-semibold text-muted">{m.valid}</dt><dd>{sgDate(p.startsAt)} – {sgDate(p.endsAt)}</dd>
                  <dt className="font-semibold text-muted">{m.outlets}</dt><dd>{p.allOutlets ? m.allOutlets : p.outlets.join(", ") || m.selectedOutlets}</dd>
                  <dt className="font-semibold text-muted">{m.eligible}</dt><dd>{p.allItems ? m.allItems : [...p.categories, ...p.items].join(", ") || m.selectedItems}</dd>
                  {p.minSpend && <><dt className="font-semibold text-muted">{m.minSpend}</dt><dd>{formatSGD(p.minSpend)}</dd></>}
                  {p.maxDiscount && <><dt className="font-semibold text-muted">{m.maxDiscount}</dt><dd>{formatSGD(p.maxDiscount)}</dd></>}
                  {p.perCustomerLimit && <><dt className="font-semibold text-muted">{m.limit}</dt><dd>{fmt(m.perCustomer, { n: p.perCustomerLimit })}{p.firstTimeOnly ? ` ${m.firstTime}` : ""}</dd></>}
                  {p.remaining !== null && <><dt className="font-semibold text-muted">{m.remaining}</dt><dd>{fmt(m.left, { n: p.remaining })}</dd></>}
                  <dt className="font-semibold text-muted">{m.combine}</dt><dd>{p.stackable ? m.canCombine : m.cannotCombine}</dd>
                </dl>
                <details className="rounded-xl bg-cream-deep/60 px-4 py-3 text-sm">
                  {/* The click area is stretched over the box padding (negative margins cancel the padding), so the line is a 44px-tall target without moving anything. */}
                  <summary className="-mx-4 -my-3 cursor-pointer px-4 py-3 font-semibold">{m.terms}</summary>
                  <div className="mt-2 space-y-1 text-muted">
                    {p.terms && <p className="whitespace-pre-line">{p.terms}</p>}
                    <p>{m.standardTerms}</p>
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-14 rounded-2xl bg-cream-deep p-6 sm:p-8" aria-labelledby="how">
        <h2 id="how" className="font-display text-2xl font-bold">{m.howTitle}</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-4">
          {m.steps.map((s, i) => (
            <li key={i} className="rounded-xl bg-paper p-4 text-sm"><span className="font-display text-2xl font-bold text-chili">{i + 1}</span><p className="mt-1">{s}</p></li>
          ))}
        </ol>
      </section>
    </div>
  );
}
