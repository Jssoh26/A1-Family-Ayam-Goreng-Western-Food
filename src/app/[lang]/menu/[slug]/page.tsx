import { mediaSrc } from "@/lib/media-src";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { FoodImage } from "@/components/site/FoodImage";
import { ArrowIcon } from "@/components/site/Icons";
import { PriceTag } from "@/components/site/MenuBrowser";
import { formatSGD } from "@/lib/money";
import { ItemViewTracker } from "@/components/site/ItemViewTracker";
import { button } from "@/components/ui/styles";
import { contentFor, menuFor } from "@/lib/localize";
import { jsonLd, pageMeta, siteUrl } from "@/lib/seo";
import { isLocale, localePath, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/messages";
import { i18nFor } from "@/i18n/server";

type Props = { params: Promise<{ lang: string; slug: string }> };
const localeOf = (lang: string): Locale => (isLocale(lang) ? lang : "en");

async function findItem(slug: string, locale: Locale) {
  const menu = await menuFor(locale);
  return { item: menu.items.find((i) => i.slug === slug) ?? null, menu };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, lang } = await params;
  const locale = localeOf(lang);
  const { t } = i18nFor(locale);
  const { item } = await findItem(slug, locale);
  if (!item) return { title: t.dish.notFound, robots: { index: false } };
  return pageMeta({
    title: `${item.name} — ${item.categoryName}`,
    description: item.description ?? fmt(t.dish.metaDescription, { name: item.name }),
    path: `/menu/${item.slug}`,
    image: item.image ? mediaSrc(item.image.path) : undefined,
    locale,
  });
}

export default async function MenuItemPage({ params }: Props) {
  const { slug, lang } = await params;
  const { t, href, locale } = i18nFor(localeOf(lang));
  const d = t.dish;
  const [{ item, menu }, notices, h] = await Promise.all([findItem(slug, locale), contentFor("notices", locale), headers()]);
  if (!item) notFound();
  const related = menu.items.filter((i) => i.categoryId === item.categoryId && i.id !== item.id).slice(0, 3);
  const ld = {
    "@context": "https://schema.org",
    "@type": "MenuItem",
    name: item.name,
    description: item.description ?? undefined,
    url: `${siteUrl()}${localePath(locale, `/menu/${item.slug}`)}`,
    ...(item.image?.isRealPhoto ? { image: `${siteUrl()}${mediaSrc(item.image.path)}` } : {}),
    ...(item.price ? { offers: { "@type": "Offer", price: item.promoPrice ?? item.price, priceCurrency: "SGD", availability: item.isAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } } : {}),
  };
  return (
    <article className="site-wrap pb-20 pt-8">
      <script type="application/ld+json" nonce={h.get("x-nonce") ?? undefined} dangerouslySetInnerHTML={jsonLd(ld)} />
      <ItemViewTracker menuItemId={item.id} />
      <nav aria-label={d.breadcrumb} className="text-sm text-muted">
        <Link href={href("/menu")} className="hover:underline">{d.menu}</Link> <span aria-hidden>/</span> <span>{item.categoryName}</span>
      </nav>
      <div className="mt-6 grid gap-8 md:grid-cols-2 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
        <FoodImage image={item.image} name={item.name} className="aspect-square rounded-[var(--radius-card)] shadow-[var(--shadow-card)]" priority sizes="(max-width: 768px) 100vw, 50vw" labels={t.food} />
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili-deep">{item.categoryName}</p>
          <h1 className="mt-2 font-display text-4xl leading-[1.1] font-bold tracking-tight text-balance text-charcoal sm:text-5xl">{item.name}</h1>
          {item.nameZh && <p className="mt-1 text-xl text-muted" lang="zh">{item.nameZh}</p>}
          <div className="mt-5 flex items-center gap-3 text-xl"><PriceTag price={item.price} promoPrice={item.promoPrice} labels={t.menu} /></div>
          {item.outletNotes.length > 0 && (
            <ul className="mt-3 space-y-0.5 text-sm text-muted">
              {item.outletNotes.map((n) => <li key={n.outlet}>{!n.available ? fmt(d.notAvailableAt, { outlet: n.outlet }) : fmt(d.atOutlet, { outlet: n.outlet, price: n.price ? formatSGD(n.price) : d.priceAtStall })}</li>)}
            </ul>
          )}
          {!item.isAvailable && <p className="mt-4 rounded-xl bg-charcoal px-4 py-2 text-sm font-semibold text-cream">{d.unavailable}</p>}
          {item.description && <p className="mt-6 text-lg leading-relaxed text-ink">{item.description}</p>}
          {item.dietaryNotes && <p className="mt-4 rounded-xl bg-cream-deep px-4 py-3 text-sm"><strong>{d.dietary} </strong>{item.dietaryNotes}</p>}
          {item.tags.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">{item.tags.map((t) => <li key={t} className="rounded-full bg-paper px-3 py-1 text-sm ring-1 ring-line">{t}</li>)}</ul>
          )}
          {notices && <p className="mt-6 text-xs leading-relaxed text-muted">{notices.allergen}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={href("/outlets")} className={button("primary", "md")}>{t.common.findStall} <ArrowIcon /></Link>
            <Link href={href("/menu")} className={button("outline", "md")}>{d.back}</Link>
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-16" aria-labelledby="related">
          <h2 id="related" className="font-display text-2xl font-bold">{fmt(d.more, { category: locale === "en" ? item.categoryName.toLowerCase() : item.categoryName })}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {related.map((r) => (
              <li key={r.id} className="card-cell">
                <Link href={href(`/menu/${r.slug}`)} data-cursor="card" className="card-lift group block h-full overflow-hidden rounded-[var(--radius-card)] bg-paper shadow-[var(--shadow-card)]">
                  <FoodImage image={r.image} name={r.name} className="aspect-[4/3]" sizes="(min-width: 640px) 33vw, 100vw" labels={t.food} />
                  <p className="p-4 font-semibold">{r.name}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
