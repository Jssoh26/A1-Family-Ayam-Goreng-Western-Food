import "server-only";
import { CONTENT_KEYS } from "./content";
import { db } from "./db";
import {
  CONTENT_GROUP_LABELS, TRANSLATION_LOCALES, TYPE_LABELS, fieldsFor, sourceHash,
  type FieldDef, type ResourceType, type TranslationLocale, type TranslationValue,
} from "./translations";

// Admin-side view of translations: what can be translated, the English it is
// translated from, and the state of each field in each language.

export type FieldStatus = "published" | "outdated" | "draft" | "missing" | "none";
export const STATUS_LABEL: Record<FieldStatus, string> = {
  published: "Published", outdated: "English changed", draft: "Draft", missing: "Missing", none: "No English text",
};

export interface Resource {
  type: ResourceType;
  id: string;
  label: string;
  /** Where it appears, e.g. "Menu item · Burgers". */
  context: string;
  /** Public page to check it on (unprefixed; the admin page adds the language). */
  publicPath: string;
}

export interface FieldState {
  def: FieldDef;
  english: TranslationValue | null;
  draft: TranslationValue | null;
  draftIsAi: boolean;
  draftUpdatedAt: Date | null;
  published: TranslationValue | null;
  publishedAt: Date | null;
  status: FieldStatus;
  /** A draft that differs from what is published. */
  hasDraft: boolean;
}

const isEmpty = (v: TranslationValue | null | undefined) => v == null || (Array.isArray(v) ? v.every((x) => !x.trim()) : !v.trim());

/** Every resource with something to translate, in admin display order. */
export async function listResources(): Promise<Resource[]> {
  const sql = db();
  const [content, cats, items, timeline, promos] = await Promise.all([
    sql`select key from app.content_entries where published_version is not null`,
    sql`select id, name from app.menu_categories where is_active order by display_order, name`,
    sql`select m.id, m.name, m.slug, c.name as category from app.menu_items m join app.menu_categories c on c.id = m.category_id
         where m.status = 'published' and (coalesce(m.description, '') <> '' or coalesce(m.dietary_notes, '') <> '')
         order by c.display_order, m.display_order, m.name`,
    sql`select id, year, title, is_published from app.timeline_entries order by year, display_order`,
    sql`select id, name, status, ends_at from app.promotions where is_public and status in ('active','scheduled','draft') order by starts_at desc`,
  ]);
  const have = new Set(content.map((r) => r.key as string));
  const contentPaths: Record<string, string> = { "home.hero": "/", brand: "/", "about.story": "/our-story", announcement: "/", notices: "/notices" };
  return [
    ...CONTENT_KEYS.filter((k) => have.has(k) && fieldsFor("content", k).length).map((k) => ({
      type: "content" as const, id: k, label: CONTENT_GROUP_LABELS[k] ?? k, context: TYPE_LABELS.content, publicPath: contentPaths[k] ?? "/",
    })),
    ...cats.map((r) => ({ type: "menu_category" as const, id: r.id as string, label: r.name as string, context: TYPE_LABELS.menu_category, publicPath: "/menu" })),
    ...items.map((r) => ({ type: "menu_item" as const, id: r.id as string, label: r.name as string, context: `${TYPE_LABELS.menu_item} · ${r.category as string}`, publicPath: `/menu/${r.slug as string}` })),
    ...timeline.map((r) => ({ type: "timeline_entry" as const, id: r.id as string, label: `${r.year as number} · ${r.title as string}`, context: `${TYPE_LABELS.timeline_entry}${r.is_published ? "" : " (hidden on website)"}`, publicPath: "/our-story" })),
    ...promos.map((r) => ({ type: "promotion" as const, id: r.id as string, label: r.name as string, context: `${TYPE_LABELS.promotion} · ${r.status as string}`, publicPath: "/promotions" })),
  ];
}

/** The English text of every translatable field of one resource (null when the resource doesn't exist). */
export async function loadEnglish(type: ResourceType, id: string): Promise<Record<string, TranslationValue | null> | null> {
  if (type === "content" ? !fieldsFor("content", id).length : !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await bulkEnglish([{ type, id }])).get(`${type}:${id}`) ?? null;
}

function statusOf(english: TranslationValue | null, published: TranslationValue | null, publishedHash: string | null, draft: TranslationValue | null): FieldStatus {
  if (isEmpty(english)) return "none";
  if (!isEmpty(published)) return publishedHash === sourceHash(english) ? "published" : "outdated";
  return isEmpty(draft) ? "missing" : "draft";
}

/** Field-by-field state of one resource in one language. */
export async function loadFieldStates(type: ResourceType, id: string, locale: TranslationLocale): Promise<FieldState[] | null> {
  const english = await loadEnglish(type, id);
  if (!english) return null;
  const rows = await db()`
    select field, draft_value, draft_is_ai, draft_updated_at, published_value, source_hash, published_at
      from app.translations where resource_type = ${type} and resource_id = ${id} and locale = ${locale}`;
  const byField = new Map(rows.map((r) => [r.field as string, r]));
  return fieldsFor(type, id).map((def) => {
    const r = byField.get(def.field);
    const draft = (r?.draft_value as TranslationValue | null) ?? null;
    const published = (r?.published_value as TranslationValue | null) ?? null;
    const en = english[def.field] ?? null;
    return {
      def, english: en, draft, published,
      draftIsAi: Boolean(r?.draft_is_ai), draftUpdatedAt: (r?.draft_updated_at as Date | null) ?? null, publishedAt: (r?.published_at as Date | null) ?? null,
      status: statusOf(en, published, (r?.source_hash as string | null) ?? null, draft),
      hasDraft: !isEmpty(draft) && JSON.stringify(draft) !== JSON.stringify(published),
    };
  });
}

export type Counts = Record<FieldStatus, number> & { drafts: number };

/** Status counts for every resource × language, for the overview table (one query for all translations). */
export async function overview(resources: Resource[]): Promise<Map<string, Record<TranslationLocale, Counts>>> {
  const sql = db();
  const rows = await sql`select resource_type, resource_id, field, locale, draft_value, published_value, source_hash from app.translations`;
  const tr = new Map(rows.map((r) => [`${r.resource_type}:${r.resource_id}:${r.field}:${r.locale}`, r]));
  const out = new Map<string, Record<TranslationLocale, Counts>>();
  // English for every resource, loaded per type in bulk.
  const english = await bulkEnglish(resources);
  for (const res of resources) {
    const en = english.get(`${res.type}:${res.id}`) ?? {};
    const per = {} as Record<TranslationLocale, Counts>;
    for (const loc of TRANSLATION_LOCALES) {
      const c: Counts = { published: 0, outdated: 0, draft: 0, missing: 0, none: 0, drafts: 0 };
      for (const def of fieldsFor(res.type, res.id)) {
        const r = tr.get(`${res.type}:${res.id}:${def.field}:${loc}`);
        const draft = (r?.draft_value as TranslationValue | null) ?? null;
        const published = (r?.published_value as TranslationValue | null) ?? null;
        c[statusOf(en[def.field] ?? null, published, (r?.source_hash as string | null) ?? null, draft)]++;
        if (!isEmpty(draft) && JSON.stringify(draft) !== JSON.stringify(published)) c.drafts++;
      }
      per[loc] = c;
    }
    out.set(`${res.type}:${res.id}`, per);
  }
  return out;
}

async function bulkEnglish(resources: Pick<Resource, "type" | "id">[]): Promise<Map<string, Record<string, TranslationValue | null>>> {
  const sql = db();
  const ids = (t: ResourceType) => resources.filter((r) => r.type === t).map((r) => r.id);
  const out = new Map<string, Record<string, TranslationValue | null>>();
  const put = (type: ResourceType, rows: Record<string, unknown>[]) => {
    for (const r of rows) out.set(`${type}:${r.id as string}`, Object.fromEntries(fieldsFor(type, r.id as string).map((f) => [f.field, (r[f.field] as string | null) ?? null])));
  };
  const [content, cats, items, timeline, promos] = await Promise.all([
    ids("content").length ? sql`select e.key as id, v.data from app.content_entries e join app.content_versions v on v.entry_key = e.key and v.version_no = e.published_version where e.key in ${sql(ids("content"))}` : [],
    ids("menu_category").length ? sql`select id, name, description from app.menu_categories where id in ${sql(ids("menu_category"))}` : [],
    ids("menu_item").length ? sql`select id, description, dietary_notes from app.menu_items where id in ${sql(ids("menu_item"))}` : [],
    ids("timeline_entry").length ? sql`select id, date_label, title, body, image_caption from app.timeline_entries where id in ${sql(ids("timeline_entry"))}` : [],
    ids("promotion").length ? sql`select id, name, public_description, terms from app.promotions where id in ${sql(ids("promotion"))}` : [],
  ]);
  for (const r of content) {
    const data = r.data as Record<string, unknown>;
    out.set(`content:${r.id as string}`, Object.fromEntries(fieldsFor("content", r.id as string).map((f) => {
      const v = data[f.field];
      return [f.field, typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string")) ? (v as TranslationValue) : null];
    })));
  }
  put("menu_category", cats as Record<string, unknown>[]);
  put("menu_item", items as Record<string, unknown>[]);
  put("timeline_entry", timeline as Record<string, unknown>[]);
  put("promotion", promos as Record<string, unknown>[]);
  return out;
}

export { isEmpty };
