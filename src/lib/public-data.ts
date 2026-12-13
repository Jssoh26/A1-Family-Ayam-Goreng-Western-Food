import "server-only";
import { formatPressDate, mediaSrc, type DatePrecision } from "./press-date";
import type { HourException, PublicHoliday } from "./hours";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { TAGS } from "./settings";

// Read models for the public website. Only published / active / verified
// rows are ever selected here. Cached with tags so admin changes show up
// immediately (admin actions call revalidateTag).

export interface PublicMenuItem {
  id: string;
  slug: string;
  name: string;
  nameZh: string | null;
  description: string | null;
  price: string | null; // null = placeholder, price not yet confirmed
  promoPrice: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
  tags: string[];
  dietaryNotes: string | null;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  image: { path: string; alt: string; isRealPhoto: boolean } | null;
  /** Only outlets where this item differs from the standard: its own price, or not offered there. */
  outletNotes: { outlet: string; price: string | null; available: boolean }[];
}

export interface PublicCategory { id: string; slug: string; name: string; nameZh: string | null; description: string | null }

export const getPublicMenu = unstable_cache(
  async (): Promise<{ categories: PublicCategory[]; items: PublicMenuItem[] }> => {
    const sql = db();
    const categories = await sql`
      select id, slug, name, name_zh, description from app.menu_categories
       where is_active and exists (select 1 from app.menu_items m where m.category_id = menu_categories.id and m.status = 'published')
       order by display_order, name`;
    const items = await sql`
      select m.id, m.slug, m.name, m.name_zh, m.description, m.price::text as price,
             case when m.promo_price is not null
                   and (m.promo_starts_at is null or m.promo_starts_at <= now())
                   and (m.promo_ends_at is null or m.promo_ends_at > now())
                  then m.promo_price::text end as promo_price,
             m.is_available, m.is_featured, m.tags, m.dietary_notes,
             c.id as category_id, c.slug as category_slug, c.name as category_name,
             img.storage_path, img.alt_text, img.is_real_photo,
             (select coalesce(json_agg(json_build_object('outlet', o.name, 'price', a.price::text, 'available', a.is_available) order by o.display_order), '[]'::json)
                from app.outlet_menu_availability a join app.outlets o on o.id = a.outlet_id and o.status = 'active'
               where a.menu_item_id = m.id and (not a.is_available or (a.price is not null and a.price is distinct from m.price))) as outlet_notes
        from app.menu_items m
        join app.menu_categories c on c.id = m.category_id and c.is_active
        left join lateral (
          select storage_path, alt_text, is_real_photo from app.menu_item_images i
           where i.menu_item_id = m.id order by is_cover desc, display_order limit 1) img on true
       where m.status = 'published'
       order by c.display_order, m.display_order, m.name`;
    return {
      categories: categories.map((c) => ({ id: c.id as string, slug: c.slug as string, name: c.name as string, nameZh: c.name_zh as string | null, description: c.description as string | null })),
      items: items.map((m) => ({
        id: m.id as string,
        slug: m.slug as string,
        name: m.name as string,
        nameZh: m.name_zh as string | null,
        description: m.description as string | null,
        price: m.price as string | null,
        promoPrice: m.promo_price as string | null,
        isAvailable: m.is_available as boolean,
        isFeatured: m.is_featured as boolean,
        tags: (m.tags as string[]) ?? [],
        dietaryNotes: m.dietary_notes as string | null,
        categoryId: m.category_id as string,
        categorySlug: m.category_slug as string,
        categoryName: m.category_name as string,
        image: m.storage_path ? { path: m.storage_path as string, alt: (m.alt_text as string) || (m.name as string), isRealPhoto: m.is_real_photo as boolean } : null,
        outletNotes: (m.outlet_notes as PublicMenuItem["outletNotes"]) ?? [],
      })),
    };
  },
  ["public-menu"],
  { tags: [TAGS.menu], revalidate: 300 },
);

export interface OpeningHours { day: number; open: string; close: string; closed?: boolean }
export interface PublicOutlet {
  id: string; slug: string; name: string; coffeeshopName: string | null; addressLine: string; unitNo: string | null;
  postalCode: string; latitude: number | null; longitude: number | null; phone: string | null;
  openingHours: OpeningHours[]; hoursNote: string | null; googleMapsUrl: string | null; googleBusinessUrl: string | null;
  googlePlaceId: string | null;
  notice: string | null; temporarilyClosed: boolean; closedUntil: string | null;
  /** Hour exceptions (public holidays etc.) from yesterday onwards. */
  exceptions: HourException[];
}

export const getPublicOutlets = unstable_cache(
  async (): Promise<PublicOutlet[]> => {
    const rows = await db()`
      select o.id, o.slug, o.name, o.coffeeshop_name, o.address_line, o.unit_no, o.postal_code, o.latitude::float8 as lat, o.longitude::float8 as lng,
             o.phone, o.opening_hours, o.hours_note, o.google_maps_url, o.google_business_url, o.google_place_id,
             o.public_notice, o.temporarily_closed and (o.closed_until is null or o.closed_until >= (now() at time zone 'Asia/Singapore')::date) as temporarily_closed,
             o.closed_until::text as closed_until,
             coalesce((select json_agg(json_build_object('date', e.on_date::text, 'closed', e.is_closed, 'open', e.open_time, 'close', e.close_time, 'note', e.note) order by e.on_date)
                         from app.outlet_hour_exceptions e
                        where e.outlet_id = o.id and e.on_date >= (now() at time zone 'Asia/Singapore')::date - 1), '[]'::json) as exceptions
        from app.outlets o where o.status = 'active' order by o.display_order, o.name`;
    return rows.map((o) => ({
      id: o.id as string, slug: o.slug as string, name: o.name as string, coffeeshopName: o.coffeeshop_name as string | null,
      addressLine: o.address_line as string, unitNo: o.unit_no as string | null, postalCode: o.postal_code as string,
      latitude: o.lat as number | null, longitude: o.lng as number | null, phone: o.phone as string | null,
      openingHours: (o.opening_hours as OpeningHours[]) ?? [], hoursNote: o.hours_note as string | null,
      googleMapsUrl: o.google_maps_url as string | null, googleBusinessUrl: o.google_business_url as string | null,
      googlePlaceId: o.google_place_id as string | null,
      notice: o.public_notice as string | null, temporarilyClosed: Boolean(o.temporarily_closed), closedUntil: o.temporarily_closed ? (o.closed_until as string | null) : null,
      exceptions: (o.exceptions as HourException[]) ?? [],
    }));
  },
  ["public-outlets"],
  { tags: [TAGS.outlets], revalidate: 300 },
);

export interface PublicReview {
  id: string; outletId: string | null; outletName: string | null; source: string; reviewerName: string | null;
  rating: number | null; content: string; reviewDate: string | null; sourceUrl: string | null;
}

export const getPublicReviews = unstable_cache(
  async (): Promise<PublicReview[]> => {
    const rows = await db()`
      select r.id, r.outlet_id, o.name as outlet_name, r.source,
             case when r.show_reviewer_name then r.reviewer_name end as reviewer_name,
             r.rating, r.content, to_char(r.review_date, 'YYYY-MM-DD') as review_date, r.source_url
        from app.reviews r left join app.outlets o on o.id = r.outlet_id and o.status = 'active'
       where r.is_published and r.is_verified
       order by r.review_date desc nulls last, r.created_at desc limit 60`;
    return rows.map((r) => ({
      id: r.id as string, outletId: r.outlet_id as string | null, outletName: r.outlet_name as string | null,
      source: r.source as string, reviewerName: r.reviewer_name as string | null, rating: r.rating as number | null,
      content: r.content as string, reviewDate: r.review_date as string | null, sourceUrl: r.source_url as string | null,
    }));
  },
  ["public-reviews"],
  { tags: [TAGS.reviews], revalidate: 300 },
);

export interface TimelineEntry {
  id: string; year: number; dateLabel: string | null; title: string; body: string; sourceLabel: string | null; sourceUrl: string | null;
  image: { path: string; alt: string; caption: string | null; credit: string | null } | null;
}
export interface MediaFeature {
  id: string; publication: string; title: string; url: string; year: number | null; summary: string | null;
  /** Only set when the date was checked on the article; formatted at its verified precision. */
  dateText: string | null; dateIso: string | null;
  logo: { src: string; alt: string } | null; thumbnail: { src: string; alt: string } | null;
}
export interface SocialPost { id: string; platform: string; postUrl: string; imagePath: string | null; caption: string | null }

export const getHeritage = unstable_cache(
  async (): Promise<{ timeline: TimelineEntry[]; media: MediaFeature[]; social: SocialPost[] }> => {
    const sql = db();
    const [timeline, media, social] = await Promise.all([
      sql`select id, year, date_label, title, body, source_label, source_url, image_path, image_alt, image_caption, image_credit, image_is_real
            from app.timeline_entries where is_published and is_verified order by year, display_order`,
      sql`select id, publication, title, url, year, summary, published_on::text as published_on, date_precision, date_verified,
                 logo_path, logo_alt, thumbnail_path, thumbnail_alt, thumbnail_permission
            from app.media_features where is_published order by display_order, published_on desc nulls last`,
      sql`select id, platform, post_url, image_path, caption from app.social_posts where is_published order by display_order limit 12`,
    ]);
    return {
      timeline: timeline.map((t) => ({
        id: t.id as string, year: t.year as number, dateLabel: t.date_label as string | null, title: t.title as string, body: t.body as string,
        sourceLabel: t.source_label as string | null, sourceUrl: t.source_url as string | null,
        // Real photographs only (also enforced by a database constraint).
        image: t.image_path && t.image_is_real ? { path: mediaSrc(t.image_path as string), alt: t.image_alt as string, caption: t.image_caption as string | null, credit: t.image_credit as string | null } : null,
      })),
      media: media.map((m) => {
        const verified = Boolean(m.date_verified);
        return {
          id: m.id as string, publication: m.publication as string, title: m.title as string, url: m.url as string,
          year: verified ? (m.year as number | null) : null, summary: m.summary as string | null,
          dateText: verified ? formatPressDate(m.published_on as string | null, m.date_precision as DatePrecision) : null,
          dateIso: verified && m.published_on ? (m.date_precision === "day" ? (m.published_on as string) : m.date_precision === "month" ? (m.published_on as string).slice(0, 7) : (m.published_on as string).slice(0, 4)) : null,
          logo: m.logo_path ? { src: mediaSrc(m.logo_path as string), alt: (m.logo_alt as string) || (m.publication as string) } : null,
          thumbnail: m.thumbnail_path && m.thumbnail_permission ? { src: mediaSrc(m.thumbnail_path as string), alt: m.thumbnail_alt as string } : null,
        };
      }),
      social: social.map((s) => ({ id: s.id as string, platform: s.platform as string, postUrl: s.post_url as string, imagePath: s.image_path as string | null, caption: s.caption as string | null })),
    };
  },
  ["public-heritage"],
  { tags: [TAGS.timeline, TAGS.content], revalidate: 300 },
);

export interface PublicPromotion {
  id: string; name: string; description: string | null; code: string; discountType: string; discountValue: string | null;
  freeItemName: string | null; minSpend: string | null; maxDiscount: string | null; startsAt: string; endsAt: string;
  allOutlets: boolean; outlets: string[]; allItems: boolean; items: string[]; categories: string[];
  perCustomerLimit: number | null; firstTimeOnly: boolean; stackable: boolean; terms: string | null; remaining: number | null;
}

export const getPublicPromotions = unstable_cache(
  async (): Promise<PublicPromotion[]> => {
    const rows = await db()`
      select p.id, p.name, p.public_description, p.code, p.discount_type, p.discount_value::text, fi.name as free_item_name,
             p.min_spend::text, p.max_discount::text, p.starts_at, p.ends_at, p.all_outlets, p.all_items,
             p.per_customer_limit, p.first_time_only, p.stackable, p.terms,
             case when p.total_redemption_limit is null then null else greatest(p.total_redemption_limit -
               (select count(*) from app.promotion_redemptions r where r.promotion_id = p.id and r.status = 'confirmed'), 0) end as remaining,
             coalesce((select array_agg(o.name order by o.display_order) from app.promotion_outlets po join app.outlets o on o.id = po.outlet_id and o.status = 'active' where po.promotion_id = p.id), '{}') as outlets,
             coalesce((select array_agg(m.name) from app.promotion_items pi join app.menu_items m on m.id = pi.menu_item_id where pi.promotion_id = p.id), '{}') as items,
             coalesce((select array_agg(c.name) from app.promotion_categories pc join app.menu_categories c on c.id = pc.category_id where pc.promotion_id = p.id), '{}') as categories
        from app.promotions p left join app.menu_items fi on fi.id = p.free_item_id
       where p.status = 'active' and p.is_public and p.starts_at <= now() and p.ends_at > now()
       order by p.ends_at`;
    return rows.map((p) => ({
      id: p.id as string, name: p.name as string, description: p.public_description as string | null, code: p.code as string,
      discountType: p.discount_type as string, discountValue: p.discount_value as string | null, freeItemName: p.free_item_name as string | null,
      minSpend: p.min_spend as string | null, maxDiscount: p.max_discount as string | null,
      startsAt: (p.starts_at as Date).toISOString(), endsAt: (p.ends_at as Date).toISOString(),
      allOutlets: p.all_outlets as boolean, outlets: p.outlets as string[], allItems: p.all_items as boolean,
      items: p.items as string[], categories: p.categories as string[], perCustomerLimit: p.per_customer_limit as number | null,
      firstTimeOnly: p.first_time_only as boolean, stackable: p.stackable as boolean, terms: p.terms as string | null,
      remaining: p.remaining === null ? null : Number(p.remaining),
    }));
  },
  ["public-promotions"],
  { tags: [TAGS.promotions], revalidate: 60 },
);

/** Singapore public holidays entered by staff, from yesterday onwards (about a year ahead). */
export const getPublicHolidays = unstable_cache(
  async (): Promise<PublicHoliday[]> => {
    const rows = await db()`
      select on_date::text as date, name from app.public_holidays
       where on_date >= (now() at time zone 'Asia/Singapore')::date - 1
         and on_date <= (now() at time zone 'Asia/Singapore')::date + 400
       order by on_date`;
    return rows.map((r) => ({ date: r.date as string, name: r.name as string }));
  },
  ["public-holidays"],
  { tags: [TAGS.outlets], revalidate: 3600 },
);
