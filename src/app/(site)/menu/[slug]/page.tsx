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
import { getContent } from "@/lib/content";
import { getPublicMenu } from "@/lib/public-data";
import { jsonLd, pageMeta, siteUrl } from "@/lib/seo";

async function findItem(slug: string) {
  const menu = await getPublicMenu();
  return { item: menu.items.find((i) => i.slug === slug) ?? null, menu };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { item } = await findItem(slug);
  if (!item) return { title: "Dish not found", robots: { index: false } };
  return pageMeta({
    title: `${item.name} — ${item.categoryName}`,
    description: item.description ?? `${item.name} from A1 Family Ayam Goreng & Western Food, old-school Singapore Western food.`,
    path: `/menu/${item.slug}`,
    image: item.image ? `/media/${item.image.path}` : undefined,
  });
}

export default async function MenuItemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [{ item, menu }, notices, h] = await Promise.all([findItem(slug), getContent("notices"), headers()]);
  if (!item) notFound();
  const related = menu.items.filter((i) => i.categoryId === item.categoryId && i.id !== item.id).slice(0, 3);
  const ld = {
    "@context": "https://schema.org",
    "@type": "MenuItem",
    name: item.name,
    description: item.description ?? undefined,
    url: `${siteUrl()}/menu/${item.slug}`,
    ...(item.image?.isRealPhoto ? { image: `${siteUrl()}/media/${item.image.path}` } : {}),
    ...(item.price ? { offers: { "@type": "Offer", price: item.promoPrice ?? item.price, priceCurrency: "SGD", availability: item.isAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } } : {}),
  };
  return (
    <article className="safe-x mx-auto max-w-5xl pb-20 pt-8">
      <script type="application/ld+json" nonce={h.get("x-nonce") ?? undefined} dangerouslySetInnerHTML={jsonLd(ld)} />
      <ItemViewTracker menuItemId={item.id} />
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/menu" className="hover:underline">Menu</Link> <span aria-hidden>/</span> <span>{item.categoryName}</span>
      </nav>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        <FoodImage image={item.image} name={item.name} className="aspect-square rounded-[var(--radius-card)] shadow-[var(--shadow-card)]" priority sizes="(max-width: 768px) 100vw, 50vw" />
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili">{item.categoryName}</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-charcoal">{item.name}</h1>
          {item.nameZh && <p className="mt-1 text-xl text-muted" lang="zh">{item.nameZh}</p>}
          <div className="mt-5 flex items-center gap-3 text-xl"><PriceTag price={item.price} promoPrice={item.promoPrice} /></div>
          {item.outletNotes.length > 0 && (
            <ul className="mt-3 space-y-0.5 text-sm text-muted">
              {item.outletNotes.map((n) => <li key={n.outlet}>{!n.available ? `Not available at ${n.outlet}` : `At ${n.outlet}: ${n.price ? formatSGD(n.price) : "price at the stall"}`}</li>)}
            </ul>
          )}
          {!item.isAvailable && <p className="mt-4 rounded-xl bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Currently unavailable — please check at the stall.</p>}
          {item.description && <p className="mt-6 text-lg leading-relaxed text-ink">{item.description}</p>}
          {item.dietaryNotes && <p className="mt-4 rounded-xl bg-cream-deep px-4 py-3 text-sm"><strong>Dietary notes: </strong>{item.dietaryNotes}</p>}
          {item.tags.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">{item.tags.map((t) => <li key={t} className="rounded-full bg-paper px-3 py-1 text-sm ring-1 ring-line">{t}</li>)}</ul>
          )}
          {notices && <p className="mt-6 text-xs leading-relaxed text-muted">{notices.allergen}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/outlets" className={button("primary", "md")}>Find our stall <ArrowIcon /></Link>
            <Link href="/menu" className={button("outline", "md")}>Back to menu</Link>
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-16" aria-labelledby="related">
          <h2 id="related" className="font-display text-2xl font-bold">More {item.categoryName.toLowerCase()}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {related.map((r) => (
              <li key={r.id}>
                <Link href={`/menu/${r.slug}`} className="group block overflow-hidden rounded-2xl bg-paper shadow-[var(--shadow-card)]">
                  <FoodImage image={r.image} name={r.name} className="aspect-[4/3]" />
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
