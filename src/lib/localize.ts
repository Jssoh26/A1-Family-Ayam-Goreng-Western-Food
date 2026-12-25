import "server-only";
import type { Locale } from "@/i18n/config";
import { getContent, type ContentKey, type ContentOf } from "./content";
import { getHeritage, getPublicMenu, getPublicPromotions } from "./public-data";
import { FIELDS, translator, type Translator } from "./translations";

// Public data in the page's language. Each function returns exactly what the
// English loader returns, with published, up-to-date translations swapped in
// field by field (English for everything else). See lib/translations.ts.

function overlayContent<K extends ContentKey>(key: K, data: ContentOf<K>, tx: Translator): ContentOf<K> {
  const out = { ...data } as Record<string, unknown>;
  for (const f of FIELDS.contentByKey[key] ?? []) {
    const v = out[f.field];
    if (typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string"))) out[f.field] = tx.tr("content", key, f.field, v as string | string[]);
  }
  return out as ContentOf<K>;
}

/** Published content block in `locale`, plus which fields are still in English. */
export async function contentFor<K extends ContentKey>(key: K, locale: Locale): Promise<ContentOf<K> | null> {
  const [data, tx] = await Promise.all([getContent(key), translator(locale)]);
  return data ? overlayContent(key, data, tx) : null;
}

/** Fields of a content block that are shown in English on a translated page. */
export async function englishFields<K extends ContentKey>(key: K, locale: Locale): Promise<Set<string>> {
  if (locale === "en") return new Set();
  const [data, tx] = await Promise.all([getContent(key), translator(locale)]);
  const out = new Set<string>();
  for (const f of FIELDS.contentByKey[key] ?? []) {
    const v = (data as Record<string, unknown> | null)?.[f.field];
    if ((typeof v === "string" || Array.isArray(v)) && v.length > 0 && !tx.has("content", key, f.field, v)) out.add(f.field);
  }
  return out;
}

/** For the `lang` attribute: "en-SG" for a field that a translated page still shows in English, so it is read out, spaced and set as English. */
export async function englishLang(key: ContentKey, locale: Locale): Promise<(field: string) => "en-SG" | undefined> {
  const fields = await englishFields(key, locale);
  return (field) => (fields.has(field) ? "en-SG" : undefined);
}

export async function menuFor(locale: Locale) {
  const [menu, tx] = await Promise.all([getPublicMenu(), translator(locale)]);
  if (locale === "en") return menu;
  const catName = new Map(menu.categories.map((c) => [c.id, tx.tr("menu_category", c.id, "name", c.name)]));
  return {
    categories: menu.categories.map((c) => ({ ...c, name: catName.get(c.id)!, description: tx.tr("menu_category", c.id, "description", c.description) })),
    items: menu.items.map((i) => ({
      ...i,
      categoryName: catName.get(i.categoryId) ?? i.categoryName,
      description: tx.tr("menu_item", i.id, "description", i.description),
      dietaryNotes: tx.tr("menu_item", i.id, "dietary_notes", i.dietaryNotes),
    })),
  };
}

export async function heritageFor(locale: Locale) {
  const [h, tx] = await Promise.all([getHeritage(), translator(locale)]);
  if (locale === "en") return h;
  return {
    ...h,
    timeline: h.timeline.map((e) => ({
      ...e,
      dateLabel: tx.tr("timeline_entry", e.id, "date_label", e.dateLabel),
      title: tx.tr("timeline_entry", e.id, "title", e.title),
      body: tx.tr("timeline_entry", e.id, "body", e.body),
      image: e.image ? { ...e.image, caption: tx.tr("timeline_entry", e.id, "image_caption", e.image.caption) } : null,
    })),
  };
}

export async function promotionsFor(locale: Locale) {
  const [promos, tx] = await Promise.all([getPublicPromotions(), translator(locale)]);
  if (locale === "en") return promos;
  return promos.map((p) => ({
    ...p,
    name: tx.tr("promotion", p.id, "name", p.name),
    description: tx.tr("promotion", p.id, "public_description", p.description),
    terms: tx.tr("promotion", p.id, "terms", p.terms),
  }));
}
