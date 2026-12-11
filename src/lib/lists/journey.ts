import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const JOURNEY_STATES = [
  { value: "published", label: "On website" }, { value: "hidden", label: "Hidden" },
  { value: "unverified", label: "Unverified" }, { value: "no_photo", label: "No photo" },
];

export function journeyFilters(sql: Sql, sp: SP) {
  const st = listState(sp, ["year", "title"]);
  const state = JOURNEY_STATES.some((s) => s.value === one(sp, "state")) ? one(sp, "state")! : null;
  const like = likePattern(st.q);
  const where = sql`(${st.q} = '' or t.title ilike ${like} or t.body ilike ${like} or t.year::text = ${st.q})
    and (${state}::text is null
      or (${state} = 'published' and t.is_published) or (${state} = 'hidden' and not t.is_published)
      or (${state} = 'unverified' and not t.is_verified) or (${state} = 'no_photo' and t.image_path is null))`;
  // Default: chronological (oldest first), as on the website.
  const desc = st.sort !== null && st.dir === "desc";
  const order = st.sort === "title" ? sql`t.title ${desc ? sql`desc` : sql`asc`}` : sql`t.year ${desc ? sql`desc` : sql`asc`}, t.display_order`;
  return { ...st, state, where, order };
}

export function pressFilters(sql: Sql, sp: SP) {
  const st = listState(sp, ["date", "publication"]);
  const state = ["published", "hidden"].includes(one(sp, "state") ?? "") ? one(sp, "state")! : null;
  const like = likePattern(st.q);
  const where = sql`(${st.q} = '' or m.publication ilike ${like} or m.title ilike ${like})
    and (${state}::text is null or m.is_published = (${state} = 'published'))`;
  const order = st.sort === "publication" ? sql`m.publication ${st.dir === "desc" ? sql`desc` : sql`asc`}`
    : st.sort === "date" ? sql`m.published_on ${st.dir === "asc" ? sql`asc` : sql`desc`} nulls last` : sql`m.display_order, m.published_on desc nulls last`;
  return { ...st, state, where, order };
}
