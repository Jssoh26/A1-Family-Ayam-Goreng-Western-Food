"use server";
import { z } from "zod";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { invalidate } from "@/lib/revalidate";
import { rateLimit } from "@/lib/rate-limit";
import { applyMenuImport, createMenuImport, rejectMenuImport, runMenuImport, type LineDecision } from "@/lib/menu-imports";
import { optStr, safeAction, str, UserError } from "@/lib/safe-action";

async function aiAllowed(userId: string) {
  if (!(await rateLimit(`ai-user:${userId}`, 30, 3600)) || !(await rateLimit("ai-global", 300, 86400))) {
    throw new UserError("AI reading limit reached. Try again later, or update the menu by hand.");
  }
}

export const uploadMenuImportAction = safeAction("menu_import.upload", async (fd) => {
  const s = await requireAction("menu.manage");
  const outletId = z.uuid({ message: "Choose an outlet." }).parse(str(fd, "outlet_id"));
  const [o] = await db()`select id from app.outlets where id = ${outletId} and status <> 'archived'`;
  if (!o) throw new UserError("Choose an outlet.");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a screenshot to upload.");
  await aiAllowed(s.user.id);
  const id = await createMenuImport(file, outletId, s.user);
  const r = await runMenuImport(id, s.user);
  return ok(r.ok ? `Read ${r.lines} line${r.lines === 1 ? "" : "s"}. Review the changes before anything is applied.` : `Uploaded, but reading failed: ${r.error}`,
    { href: `/admin/menu/import/${id}`, hrefLabel: "Review" });
});

export const rerunMenuImportAction = safeAction("menu_import.rerun", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid().parse(str(fd, "id"));
  await aiAllowed(s.user.id);
  const r = await runMenuImport(id, s.user);
  if (!r.ok) throw new UserError(r.error);
  return ok(`Read again: ${r.lines} line${r.lines === 1 ? "" : "s"}. Earlier choices on this import were cleared.`);
});

export const applyMenuImportAction = safeAction("menu_import.apply", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid().parse(str(fd, "id"));
  const lineIds = z.array(z.uuid()).max(500).parse(fd.getAll("line").map(String));
  const decisions: LineDecision[] = lineIds.map((lineId) => ({
    lineId, accept: fd.get(`accept_${lineId}`) === "on",
    name: fd.has(`name_${lineId}`) ? str(fd, `name_${lineId}`) : null,
    price: fd.has(`price_${lineId}`) ? str(fd, `price_${lineId}`) : undefined,
    categoryId: fd.has(`category_${lineId}`) ? z.uuid().parse(str(fd, `category_${lineId}`)) : null,
  }));
  if (!decisions.some((d) => d.accept)) throw new UserError("Tick at least one change to apply, or reject the import.");
  const note = optStr(fd, "note")?.slice(0, 500) ?? null;
  const r = await applyMenuImport(id, decisions, note, s.user);
  invalidate("menu");
  const parts = [r.created && `${r.created} new draft item${r.created === 1 ? "" : "s"} (publish them from the menu when ready)`,
    r.priceChanges && `${r.priceChanges} price change${r.priceChanges === 1 ? "" : "s"}`,
    r.madeAvailable && `${r.madeAvailable} made available`, r.madeUnavailable && `${r.madeUnavailable} marked unavailable at this outlet`].filter(Boolean);
  return ok(`Applied: ${parts.join(", ")}. Past sales are unchanged.`);
});

export const rejectMenuImportAction = safeAction("menu_import.reject", async (fd) => {
  const s = await requireAction("menu.manage");
  const id = z.uuid().parse(str(fd, "id"));
  await rejectMenuImport(id, optStr(fd, "note")?.slice(0, 500) ?? null, s.user);
  return ok("Import rejected. Nothing on the menu changed.");
});
