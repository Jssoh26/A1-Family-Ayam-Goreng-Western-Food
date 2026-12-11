"use server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { GOOGLE_REVIEWS_TAG, syncOutletReviews } from "@/lib/google-reviews";
import { safeAction, str, UserError } from "@/lib/safe-action";

/** Fetches fresh reviews for every active outlet with a Place ID and records the result. */
export const refreshGoogleReviewsAction = safeAction("google_reviews.refresh", async () => {
  const s = await requireAction("reviews.manage");
  const outlets = await db()`select id, name, google_place_id from app.outlets where status = 'active' and google_place_id is not null`;
  if (!outlets.length) throw new UserError("No active outlet has a Google Place ID yet. Add one on the outlet's page.");
  const results = await Promise.all(outlets.map(async (o) => ({ name: o.name as string, r: await syncOutletReviews(o.id as string, o.google_place_id as string) })));
  revalidateTag(GOOGLE_REVIEWS_TAG, { expire: 0 });
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "google_reviews.refresh", resourceType: "integration",
    metadata: { results: results.map((x) => ({ outlet: x.name, ok: x.r.ok, code: x.r.ok ? null : x.r.code })) } });
  const failed = results.filter((x) => !x.r.ok);
  if (failed.length === results.length) throw new UserError(failed.map((x) => `${x.name}: ${x.r.ok ? "" : x.r.message}`).join(" "));
  return ok(failed.length ? `Refreshed, but ${failed.map((x) => x.name).join(", ")} failed — see below.` : "Google reviews refreshed.");
});

/** Hide/show or feature/unfeature one review. Only the review's ID and the choice are stored. */
export const moderateGoogleReviewAction = safeAction("google_reviews.moderate", async (fd) => {
  const s = await requireAction("reviews.manage");
  const name = z.string().regex(/^places\/[^/]+\/reviews\/[^/]+$/).max(400).parse(str(fd, "review_name"));
  const outletId = z.uuid().parse(str(fd, "outlet_id"));
  const op = z.enum(["hide", "show", "feature", "unfeature"]).parse(str(fd, "op"));
  const hidden = op === "hide" ? true : op === "show" ? false : null;
  const featured = op === "feature" ? true : op === "unfeature" ? false : null;
  await db()`insert into app.google_review_moderation (review_name, outlet_id, is_hidden, is_featured, updated_by)
             values (${name}, ${outletId}, ${hidden ?? false}, ${featured ?? false}, ${s.user.id})
             on conflict (review_name) do update set
               is_hidden = coalesce(${hidden}::boolean, app.google_review_moderation.is_hidden),
               is_featured = coalesce(${featured}::boolean, app.google_review_moderation.is_featured),
               updated_by = excluded.updated_by, updated_at = now()`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: `google_reviews.${op}`, resourceType: "google_review", resourceId: name });
  // No cache to clear: moderation is read fresh on every page view, so Google isn't called again.
  return ok({ hide: "Hidden from the website.", show: "Shown on the website (if rated 4★ or more).", feature: "Featured: shown first.", unfeature: "No longer featured." }[op]);
});
