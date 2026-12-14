import Image from "next/image";
import { MenuBoardBanner } from "@/components/site/MenuBoardBanner";
import { Mascot } from "@/components/site/Mascot";
import Link from "next/link";
import { MenuBrowser } from "@/components/site/MenuBrowser";
import { button } from "@/components/ui/styles";
import { i18nFor, pageLocale } from "@/i18n/server";
import { contentFor, menuFor } from "@/lib/localize";
import { getPublicPopularity } from "@/lib/popularity";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props) {
  const locale = await pageLocale(params);
  const { t } = i18nFor(locale);
  return pageMeta({ title: t.menu.metaTitle, description: t.menu.metaDescription, path: "/menu", locale });
}

export default async function MenuPage({ params, searchParams }: Props) {
  const { t, href, locale } = i18nFor(await pageLocale(params));
  const m = t.menu;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : "");
  const [{ categories, items }, notices, popularity] = await Promise.all([menuFor(locale), contentFor("notices", locale), getPublicPopularity()]);
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <header className="relative">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili">{m.eyebrow}</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-charcoal sm:text-5xl">{m.title}</h1>
          <p className="mt-3 text-lg text-muted">{m.pricesNote}</p>
        </div>
        {/* Decorative: the mascot beside the introduction on wide screens. */}
        <Mascot src="/brand/a1-family-ayam-goreng-logo-badge.webp" alt="" width={400} height={400} sizes="112px" blink helloDelay={600}
          className="absolute right-4 top-0 hidden lg:block" imageClassName="size-28 rounded-full shadow-lg ring-4 ring-yolk/60" />
      </header>

      {items.length === 0 ? (
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <figure className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal">
            <Image src="/brand/menu-board-stall.jpg" alt={m.boardAlt} width={596} height={335} className="w-full" />
            <figcaption className="px-4 py-3 text-xs text-cream/70">{m.boardCaption}</figcaption>
          </figure>
          <div className="rounded-[var(--radius-card)] bg-paper p-8 shadow-[var(--shadow-card)]">
            <h2 className="font-display text-2xl font-bold">{m.comingSoonTitle}</h2>
            <p className="mt-3 text-muted">{m.comingSoonBody}</p>
            <Link href={href("/outlets")} className={button("primary", "md", "mt-6")}>{t.common.findStall}</Link>
          </div>
        </div>
      ) : (
        <div className="mt-6">
          <MenuBrowser categories={categories} items={items} initialCat={one(sp.cat)} initialQuery={one(sp.q)}
            ranks={popularity.categoryRanks} rankedCategoryIds={popularity.rankedCategoryIds} />
        </div>
      )}

      {items.length > 0 && (
        <MenuBoardBanner src="/brand/banners/a1-family-signature-dishes.webp" width={2000} height={483} alt={t.home.bannerAlt} caption={m.bannerCaption}
          title={m.bannerTitle} scrollHint={t.common.scrollSideways} fullSizeLabel={t.common.viewFullSize} enlargeLabel={t.common.enlarge} closeLabel={t.common.closeImage} className="mt-14" />
      )}

      {notices && (
        <aside className="mt-14 grid gap-4 rounded-2xl border border-line bg-paper p-6 text-sm text-muted md:grid-cols-2" aria-label={m.noticesLabel}>
          <p><strong className="text-ink">{m.allergens} </strong>{notices.allergen}</p>
          <p><strong className="text-ink">{m.pricing} </strong>{notices.pricing}</p>
        </aside>
      )}
    </div>
  );
}
