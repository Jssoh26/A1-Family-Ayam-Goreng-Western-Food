import Image from "next/image";
import Link from "next/link";
import { MenuBrowser } from "@/components/site/MenuBrowser";
import { button } from "@/components/ui/styles";
import { getContent } from "@/lib/content";
import { getPublicMenu } from "@/lib/public-data";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Menu — Fried Chicken, Chicken Chop & Western Food",
  description: "Browse A1 Family's old-school Western menu: fried chicken, chicken chop, fish & chips, spaghetti, burgers and sides. Prices in SGD.",
  path: "/menu",
});

export default async function MenuPage() {
  const [{ categories, items }, notices] = await Promise.all([getPublicMenu(), getContent("notices")]);
  return (
    <div className="safe-x mx-auto max-w-6xl pb-20 pt-10">
      <header className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-chili">Our menu</p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-charcoal sm:text-5xl">Old-school Western, made fresh</h1>
        <p className="mt-3 text-lg text-muted">Prices in SGD. Available while stocks last — prices at the stall prevail.</p>
      </header>

      {items.length === 0 ? (
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <figure className="overflow-hidden rounded-[var(--radius-card)] bg-charcoal">
            <Image src="/brand/menu-board-stall.jpg" alt="The A1 Ayam Goreng & Western Food menu board above the stall" width={596} height={335} className="w-full" />
            <figcaption className="px-4 py-3 text-xs text-cream/70">Our menu board at the stall.</figcaption>
          </figure>
          <div className="rounded-[var(--radius-card)] bg-paper p-8 shadow-[var(--shadow-card)]">
            <h2 className="font-display text-2xl font-bold">Our online menu is coming soon</h2>
            <p className="mt-3 text-muted">
              We&apos;re confirming every dish and price before publishing them here, so the website always matches the stall. Until
              then, the menu board at the stall has our full, current menu.
            </p>
            <Link href="/outlets" className={button("primary", "md", "mt-6")}>Find our stall</Link>
          </div>
        </div>
      ) : (
        <div className="mt-6">
          <MenuBrowser categories={categories} items={items} />
        </div>
      )}

      {notices && (
        <aside className="mt-14 grid gap-4 rounded-2xl border border-line bg-paper p-6 text-sm text-muted md:grid-cols-2" aria-label="Menu notices">
          <p><strong className="text-ink">Allergens: </strong>{notices.allergen}</p>
          <p><strong className="text-ink">Pricing: </strong>{notices.pricing}</p>
        </aside>
      )}
    </div>
  );
}
