import Image from "next/image";
import Link from "next/link";
import { PageHeader } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { isUuid, type SP } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { LIBRARY_DIR, PHOTO_LIBRARY, libraryPath } from "@/lib/photo-library";
import { attachLibraryPhotoAction } from "../actions";

export const metadata = { title: "Photo library" };

export default async function PhotoLibrary({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requirePage("menu.view");
  const manage = s.permissions.has("menu.manage");
  const sp = await searchParams;
  const dish = typeof sp.dish === "string" && isUuid(sp.dish) ? sp.dish : null;
  const show = sp.show === "all" ? "all" : "unused";
  const sql = db();
  const [items, uses] = await Promise.all([
    sql`select m.id, m.slug, m.name, m.status, c.name as category from app.menu_items m join app.menu_categories c on c.id = m.category_id
         where m.status <> 'archived' order by c.display_order, m.display_order, m.name`,
    sql`select i.storage_path, i.is_cover, m.id, m.name from app.menu_item_images i join app.menu_items m on m.id = i.menu_item_id
         where i.storage_path like ${LIBRARY_DIR + "%"} and m.status <> 'archived' order by m.name`,
  ]);
  const usedBy = new Map<string, { id: string; name: string; cover: boolean }[]>();
  for (const u of uses) {
    const list = usedBy.get(u.storage_path as string) ?? [];
    list.push({ id: u.id as string, name: u.name as string, cover: u.is_cover as boolean });
    usedBy.set(u.storage_path as string, list);
  }
  const bySlug = new Map(items.map((i) => [i.slug as string, i]));
  const target = dish ? items.find((i) => i.id === dish) : undefined;
  const options = items.map((i) => ({ value: i.id as string, label: `${i.name as string} · ${i.category as string}${i.status === "draft" ? " (draft)" : ""}` }));
  const unused = PHOTO_LIBRARY.filter((p) => !usedBy.has(libraryPath(p))).length;
  const photos = show === "all" ? PHOTO_LIBRARY : PHOTO_LIBRARY.filter((p) => !usedBy.has(libraryPath(p)));
  const qs = (o: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (dish) p.set("dish", dish);
    for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
    const str = p.toString();
    return str ? `?${str}` : "";
  };

  return (
    <>
      <PageHeader title="Photo library" back={{ href: target ? `/admin/menu/${target.id as string}` : "/admin/menu", label: target ? (target.name as string) : "Menu" }}
        description="Dish photos supplied by the owner. Attach one to a dish to show it on the website menu. Nothing here appears on the website until it is attached." />
      <div className="mb-5 space-y-2 rounded-xl bg-yolk/20 px-4 py-3 text-sm">
        <p>These pictures come from the stall&apos;s menu boards, which say <strong>“photos for illustration purposes only”</strong>. The website labels them <strong>Illustrative photo</strong>. Upload a real photo on the dish&apos;s page whenever you have one.</p>
        <p className="text-muted">The supplied files are small (312 px wide), so they may look soft on large screens. Sharper originals can replace them at any time.</p>
      </div>
      {target && <p className="mb-4 rounded-xl border border-leaf/40 bg-leaf/10 px-4 py-3 text-sm">Choosing a photo for <strong>{target.name as string}</strong>. It is pre-selected in every form below.</p>}
      <nav aria-label="Filter photos" className="mb-5 flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/admin/menu/photos${qs({ show: null })}`} aria-current={show === "unused" ? "page" : undefined}
          className={`rounded-full px-3 py-1 font-semibold ${show === "unused" ? "bg-charcoal text-cream" : "bg-paper ring-1 ring-line hover:bg-cream-deep"}`}>Not on any dish ({unused})</Link>
        <Link href={`/admin/menu/photos${qs({ show: "all" })}`} aria-current={show === "all" ? "page" : undefined}
          className={`rounded-full px-3 py-1 font-semibold ${show === "all" ? "bg-charcoal text-cream" : "bg-paper ring-1 ring-line hover:bg-cream-deep"}`}>All photos ({PHOTO_LIBRARY.length})</Link>
      </nav>
      {photos.length === 0 && <p className="rounded-xl bg-paper p-6 text-sm text-muted ring-1 ring-line">Every library photo is on a dish. <Link className="font-semibold text-leaf-deep hover:underline" href={`/admin/menu/photos${qs({ show: "all" })}`}>Show all photos</Link></p>}
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {photos.map((p) => {
          const path = libraryPath(p);
          const used = usedBy.get(path) ?? [];
          const suggested = p.suggestedSlug ? bySlug.get(p.suggestedSlug) : undefined;
          const preselect = dish ?? (suggested && !used.length ? (suggested.id as string) : "");
          const key = p.file.replace(/\W/g, "");
          return (
            <li key={p.file} className="flex flex-col overflow-hidden rounded-2xl bg-paper shadow-[var(--shadow-card)] ring-1 ring-line">
              <div className="relative aspect-[4/3] bg-white">
                <Image src={path} alt={p.alt} fill sizes="(min-width: 1280px) 24rem, (min-width: 640px) 45vw, 92vw" className="object-contain" />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4 text-sm">
                <div>
                  <p className="font-display text-base font-bold leading-snug">{p.labelEn}</p>
                  <p className="text-muted" lang="zh-SG">{p.labelZh}</p>
                  <p className="mt-1 break-all font-mono text-[0.7rem] text-muted">{p.file}</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {used.length === 0 ? <Badge tone="orange">not on any dish</Badge> : used.map((u) => (
                    <Link key={u.id} href={`/admin/menu/${u.id}`} className="hover:underline"><Badge tone="green">{u.name}{u.cover ? " · cover" : ""}</Badge></Link>
                  ))}
                  {suggested && !used.some((u) => u.id === suggested.id) && <Badge tone="blue">printed name matches “{suggested.name as string}”</Badge>}
                </div>
                {manage && (
                  <details className="mt-auto" open={!!dish}>
                    <summary className="cursor-pointer font-semibold text-leaf-deep hover:underline">Add to a dish</summary>
                    <ActionForm action={attachLibraryPhotoAction} submitLabel="Add photo to dish" className="mt-3 space-y-3">
                      <input type="hidden" name="file" value={p.file} />
                      <Select label="Dish" name="id" id={`dish-${key}`} required options={options} placeholder="Choose a dish…" defaultValue={preselect} />
                      <Field label="Alt text" name="alt_text" id={`alt-${key}`} required maxLength={200} defaultValue={p.alt} hint="Describe what the photo shows. Edit it if the dish differs." />
                      <Checkbox label="Make it the dish's cover photo" name="make_cover" id={`cover-${key}`} hint="A dish with no photo always gets it as its cover." />
                    </ActionForm>
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
