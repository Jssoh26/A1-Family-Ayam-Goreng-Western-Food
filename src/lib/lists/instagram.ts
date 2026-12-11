import "server-only";
import type { Sql } from "../db";
import { one, type SP } from "../admin-query";
import { likePattern, listState } from "../list";

export const IG_STATES = [
  { value: "shown", label: "On website" }, { value: "hidden", label: "Hidden by you" }, { value: "featured", label: "Featured" },
  { value: "removed", label: "Removed on Instagram" }, { value: "no_image", label: "Image not copied yet" },
];

export function instagramFilters(sql: Sql, sp: SP) {
  const st = listState(sp, ["posted", "engagement", "priority"]);
  const state = IG_STATES.some((s) => s.value === one(sp, "state")) ? one(sp, "state")! : null;
  const account = /^[a-z0-9._]{1,30}$/.test(one(sp, "account") ?? "") ? one(sp, "account")! : null;
  const like = likePattern(st.q);
  const where = sql`(${st.q} = '' or p.caption ilike ${like} or p.shortcode = ${st.q})
    and (${account}::text is null or a.username = ${account})
    and (${state}::text is null
      or (${state} = 'shown' and not p.is_hidden and p.removed_at is null and p.image_path is not null)
      or (${state} = 'hidden' and p.is_hidden) or (${state} = 'featured' and p.is_featured)
      or (${state} = 'removed' and p.removed_at is not null) or (${state} = 'no_image' and p.image_path is null and p.removed_at is null))`;
  const dir = st.dir === "asc" ? sql`asc` : sql`desc`;
  const order = st.sort === "engagement" ? sql`(coalesce(p.like_count, 0) + coalesce(p.comments_count, 0)) ${dir}, p.posted_at desc`
    : st.sort === "priority" ? sql`p.priority ${dir}, p.posted_at desc` : sql`p.posted_at ${dir}`;
  return { ...st, state, account, where, order };
}
