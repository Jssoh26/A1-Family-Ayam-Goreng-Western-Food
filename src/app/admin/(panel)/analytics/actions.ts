"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { optStr, safeAction, str, UserError } from "@/lib/safe-action";

export const createExperimentAction = safeAction("experiments.create", async (fd) => {
  const s = await requireAction("settings.manage");
  const v = z.object({
    key: z.string().regex(/^[a-z0-9_-]{2,64}$/, "key: lower-case letters, numbers, - or _"), name: z.string().trim().min(3).max(120),
    description: z.string().trim().max(500).nullable(),
    surface: z.enum(["hero_cta", "featured_items", "promo_banner", "menu_layout", "featured_category"]),
    a: z.string().trim().min(1).max(80), b: z.string().trim().min(1).max(80), weightA: z.coerce.number().int().min(1).max(99),
  }).parse({ key: str(fd, "key"), name: str(fd, "name"), description: optStr(fd, "description"), surface: str(fd, "surface"), a: str(fd, "variant_a"), b: str(fd, "variant_b"), weightA: str(fd, "weight_a") || "50" });
  const variants = [{ key: "a", label: v.a, weight: v.weightA }, { key: "b", label: v.b, weight: 100 - v.weightA }];
  await db()`insert into app.experiments (key, name, description, surface, variants, created_by) values (${v.key}, ${v.name}, ${v.description}, ${v.surface}, ${db().json(variants)}, ${s.user.id})`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "experiments.create", resourceType: "experiment", metadata: { key: v.key } });
  return ok("Experiment saved as a draft.");
});

export const experimentStatusAction = safeAction("experiments.status", async (fd) => {
  const s = await requireAction("settings.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const status = z.enum(["draft", "paused", "completed"]).parse(str(fd, "status"));
  const [row] = await db()`update app.experiments set status = ${status} where id = ${id} returning key`;
  if (!row) throw new UserError("Not found.");
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "experiments.status", resourceType: "experiment", resourceId: id, metadata: { status } });
  return ok(`Experiment ${status}.`);
});
