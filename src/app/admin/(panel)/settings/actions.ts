"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { invalidate } from "@/lib/revalidate";
import { safeAction, str, UserError } from "@/lib/safe-action";

// Only these keys are editable here, each with its own validator.
const EDITABLE: Record<string, z.ZodType> = {
  "contact.email": z.email().max(254).nullable(),
  "contact.phone": z.string().trim().max(30).nullable(),
  "social.instagram": z.url({ protocol: /^https$/ }).nullable(),
  "social.facebook": z.url({ protocol: /^https$/ }).nullable(),
  "ordering.grabfood_url": z.url({ protocol: /^https$/, hostname: /^(app|food|r)\.grab\.com$/, error: "Paste the GrabFood share link (it starts with https://app.grab.com/ or https://food.grab.com/)." }).max(300).nullable(),
  "ordering.grabfood_listing": z.string().trim().max(80).nullable(),
  "business.entity_type": z.string().trim().max(60).nullable(),
  "outlets.hours_disclaimer": z.string().trim().max(300).nullable(),
  "finance.gst_registered": z.boolean(),
  "finance.cogs_method": z.enum(["item_cost", "purchases"]),
  "security.require_admin_mfa": z.boolean(),
  "uploads.max_mb": z.number().int().min(1).max(10),
  "documents.retention_days": z.number().int().min(365).max(3650),
  "ai.extraction_enabled": z.boolean(),
  "analytics.enabled": z.boolean(),
};

export const saveSettingAction = safeAction("settings.save", async (fd) => {
  const s = await requireAction("settings.manage");
  const key = str(fd, "key");
  const schema = EDITABLE[key];
  if (!schema) throw new UserError("That setting can't be edited here.");
  const kind = str(fd, "kind");
  const raw = str(fd, "value");
  const parsed = kind === "bool" ? fd.get("value") === "on" : kind === "number" ? Number(raw) : raw === "" ? null : raw;
  const value = schema.parse(parsed);
  const verified = fd.get("is_verified") === "on";
  const [before] = await db()`select value from app.site_settings where key = ${key}`;
  await db()`insert into app.site_settings (key, value, is_public, is_verified, updated_by) values (${key}, ${db().json(value as never)}, ${/^(contact|social|business|ordering)\./.test(key)}, ${verified}, ${s.user.id})
             on conflict (key) do update set value = excluded.value, is_verified = excluded.is_verified, updated_by = excluded.updated_by, updated_at = now()`;
  await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "settings.update", resourceType: "setting", resourceId: key, metadata: { from: before?.value ?? null, to: value } });
  invalidate("settings");
  return ok("Setting saved.");
});
