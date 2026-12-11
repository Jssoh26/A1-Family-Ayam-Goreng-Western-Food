import "server-only";
import { randomUUID } from "node:crypto";
import { db, type Tx } from "./db";
import { audit, auditTx } from "./audit";
import { sha256Hex } from "./crypto";
import { logError } from "./log";
import { fromCents, toCents, type Cents } from "./money";
import { diffMenu, type ExistingDish } from "./menu-diff";
import { getObject, putObject, validateUpload } from "./storage";
import { getSetting } from "./settings";
import { extractMenu } from "./ai/menu";
import { ExtractionUnavailable } from "./ai/extract";
import { UserError } from "./safe-action";

// Menu import: an admin uploads a screenshot of an outlet's Google menu, Claude
// reads it, and we store the differences against our menu as review lines.
// Nothing changes on the menu until an admin approves specific lines.
// Recorded sales are never touched (they keep their own price snapshots).

const MAX_BYTES = 10 * 1048576;
const MAX_PRICE: Cents = 100_000; // $1,000.00: anything above is a misread
type Actor = { id: string; email: string };

export async function createMenuImport(file: File, outletId: string, actor: Actor): Promise<string> {
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type, MAX_BYTES);
  if ("error" in v) throw new UserError(v.error);
  const sha = sha256Hex(buf);
  const [dup] = await db()`select id from app.menu_imports where sha256 = ${sha} and outlet_id = ${outletId} and status <> 'rejected'`;
  if (dup) throw new UserError("This exact screenshot was already imported for this outlet. Open it from the list below.");
  const ext = v.mime === "application/pdf" ? "pdf" : v.mime === "image/png" ? "png" : "jpg";
  const path = `private/menu-imports/${randomUUID()}.${ext}`;
  await putObject(path, buf, v.mime);
  const safeName = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 200) || "screenshot";
  const [row] = await db()`insert into app.menu_imports (outlet_id, storage_path, mime_type, sha256, original_filename, created_by)
                            values (${outletId}, ${path}, ${v.mime}, ${sha}, ${safeName}, ${actor.id}) returning id`;
  await audit({ actorUserId: actor.id, actorLabel: actor.email, action: "menu_import.upload", resourceType: "menu_import", resourceId: row.id as string, metadata: { outletId } });
  return row.id as string;
}

/** The menu as customers see it at one outlet, for comparison. */
async function existingDishes(sql: Tx | ReturnType<typeof db>, outletId: string): Promise<ExistingDish[]> {
  const rows = await sql`select m.id, m.name, m.status, coalesce(a.price, m.price)::text as eff, coalesce(a.is_available, true) as here
                           from app.menu_items m left join app.outlet_menu_availability a on a.menu_item_id = m.id and a.outlet_id = ${outletId}
                          where m.status <> 'archived'`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, status: r.status as ExistingDish["status"],
    effectivePrice: r.eff === null ? null : toCents(r.eff as string), availableHere: Boolean(r.here) }));
}

/** Reads the screenshot with Claude and records the differences. Can be re-run. */
export async function runMenuImport(id: string, actor: Actor): Promise<{ ok: true; lines: number } | { ok: false; error: string }> {
  const sql = db();
  if ((await getSetting<boolean>("ai.extraction_enabled")) === false) return { ok: false, error: "AI reading is turned off in Settings." };
  const [imp] = await sql`update app.menu_imports set status = 'processing', error_message = null
                           where id = ${id} and status in ('uploaded', 'failed', 'needs_review') returning id, outlet_id, storage_path, mime_type`;
  if (!imp) return { ok: false, error: "This import can't be read again (it's being read, or was already applied or rejected)." };
  try {
    const buf = await getObject(imp.storage_path as string);
    if (!buf) throw new Error("Stored file is missing");
    const out = await extractMenu(buf, imp.mime_type as "image/jpeg" | "image/png" | "application/pdf");
    if (out.status === "refused" || !out.result) {
      await sql`update app.menu_imports set status = 'failed', model = ${out.model}, error_message = 'The AI declined to read this image.' where id = ${id}`;
      return { ok: false, error: "The AI declined to read this image." };
    }
    const r = out.result;
    const { lines, duplicates } = diffMenu(r.items, await existingDishes(sql, imp.outlet_id as string));
    const issues = [...r.issues, ...duplicates.map((d) => `"${d}" appears more than once; only the first was used.`)];
    await sql.begin(async (tx) => {
      await tx`delete from app.menu_import_lines where import_id = ${id}`;
      let n = 0;
      for (const l of lines) {
        n++;
        await tx`insert into app.menu_import_lines (import_id, line_no, kind, extracted_name, extracted_category, extracted_price, extracted_description, confidence,
                   menu_item_id, current_price, final_name, final_price)
                 values (${id}, ${n}, ${l.kind}, ${l.extracted?.name.slice(0, 200) ?? null}, ${l.extracted?.category?.slice(0, 100) ?? null},
                   ${l.extracted?.priceCents != null ? fromCents(l.extracted.priceCents) : null}, ${l.extracted?.description?.slice(0, 500) ?? null},
                   ${l.extracted ? Math.max(0, Math.min(1, l.extracted.confidence)) : null}, ${l.itemId}, ${l.currentPrice != null ? fromCents(l.currentPrice) : null},
                   ${l.extracted?.name.slice(0, 120) ?? null}, ${l.extracted?.priceCents != null ? fromCents(l.extracted.priceCents) : null})`;
      }
      await tx`update app.menu_imports set status = 'needs_review', model = ${out.model}, overall_confidence = ${Math.max(0, Math.min(1, r.overall_confidence))},
                 issues = ${tx.json(issues as never)}, input_tokens = ${out.inputTokens}, output_tokens = ${out.outputTokens} where id = ${id}`;
      await auditTx(tx, { actorUserId: actor.id, actorLabel: actor.email, action: "menu_import.extract", resourceType: "menu_import", resourceId: id,
        metadata: { model: out.model, lines: lines.length, kinds: Object.fromEntries(["new", "updated", "unchanged", "removed"].map((k) => [k, lines.filter((l) => l.kind === k).length])) } });
    });
    return { ok: true, lines: lines.length };
  } catch (err) {
    const message = err instanceof ExtractionUnavailable ? err.message : "The AI service couldn't read this image. You can try again, or update the menu by hand.";
    if (!(err instanceof ExtractionUnavailable)) logError("menu_import.extract_failed", err, { id });
    await sql`update app.menu_imports set status = 'failed', error_message = ${message} where id = ${id}`;
    await audit({ actorUserId: actor.id, actorLabel: actor.email, action: "menu_import.extract", outcome: "failure", resourceType: "menu_import", resourceId: id });
    return { ok: false, error: message };
  }
}

export interface LineDecision { lineId: string; accept: boolean; name?: string | null; price?: string | null; categoryId?: string | null }

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "item";

function parsePrice(p: string | null | undefined, label: string): Cents | null {
  if (p === null || p === undefined || p.trim() === "") return null;
  let c: Cents;
  try { c = toCents(p); } catch { throw new UserError(`${label}: "${p}" isn't a valid price.`); }
  if (c < 0 || c > MAX_PRICE) throw new UserError(`${label}: the price must be between $0 and $1,000.`);
  return c;
}

/**
 * Sets an outlet's availability and (optionally) price for one item, keeping price history.
 * price: undefined keeps the current outlet price; null goes back to the standard price.
 * Returns whether the outlet price changed.
 */
export async function setOutletItem(tx: Tx, o: { outletId: string; itemId: string; available: boolean; price?: Cents | null; actor: Actor; importId?: string | null; reason: string }): Promise<boolean> {
  const [cur] = await tx`select a.price::text as price, a.is_available, m.price::text as base
                           from app.menu_items m left join app.outlet_menu_availability a on a.menu_item_id = m.id and a.outlet_id = ${o.outletId}
                          where m.id = ${o.itemId} for update of m`;
  if (!cur) throw new UserError("A menu item in this import no longer exists.");
  // An outlet price equal to the standard price is stored as "no override".
  const nextOverride = o.price === undefined ? (cur.price as string | null)
    : o.price === null || (cur.base !== null && o.price === toCents(cur.base as string)) ? null : fromCents(o.price);
  await tx`insert into app.outlet_menu_availability (outlet_id, menu_item_id, is_available, price, updated_by)
           values (${o.outletId}, ${o.itemId}, ${o.available}, ${nextOverride}, ${o.actor.id})
           on conflict (outlet_id, menu_item_id) do update set is_available = excluded.is_available, price = excluded.price, updated_by = excluded.updated_by, updated_at = now()`;
  if ((cur.price ?? null) !== nextOverride) {
    await tx`update app.outlet_menu_price_history set effective_to = now() where outlet_id = ${o.outletId} and menu_item_id = ${o.itemId} and effective_to is null`;
    await tx`insert into app.outlet_menu_price_history (outlet_id, menu_item_id, price, changed_by, reason, source_import_id)
             values (${o.outletId}, ${o.itemId}, ${nextOverride}, ${o.actor.id}, ${o.reason}, ${o.importId ?? null})`;
    return true;
  }
  return false;
}

/** Applies the lines an admin approved. Everything else is recorded as rejected. */
export async function applyMenuImport(id: string, decisions: LineDecision[], note: string | null, actor: Actor) {
  return db().begin(async (tx) => {
    const [imp] = await tx`select i.id, i.outlet_id, i.status, o.name as outlet_name from app.menu_imports i join app.outlets o on o.id = i.outlet_id where i.id = ${id} for update of i`;
    if (!imp) throw new UserError("Import not found.");
    if (imp.status !== "needs_review") throw new UserError("This import has already been applied or rejected, or hasn't been read yet.");
    const lines = await tx`select l.*, m.name as item_name from app.menu_import_lines l left join app.menu_items m on m.id = l.menu_item_id where l.import_id = ${id} order by l.line_no`;
    const byId = new Map(decisions.map((d) => [d.lineId, d]));
    const outlets = await tx`select id from app.outlets where status <> 'archived' and id <> ${imp.outlet_id}`;
    const defaultCat = await tx`select id from app.menu_categories order by is_active desc, display_order limit 1`;
    const done = { created: [] as string[], priced: [] as string[], unavailable: [] as string[], available: [] as string[] };
    const reason = `Google menu import for ${imp.outlet_name}`;

    for (const l of lines) {
      const d = byId.get(l.id as string);
      const accept = Boolean(d?.accept) && l.kind !== "unchanged";
      let finalName = l.final_name as string | null, finalPrice: Cents | null = l.final_price === null ? null : toCents(l.final_price as string), finalCat: string | null = null;
      if (accept) {
        const label = (l.extracted_name ?? l.item_name ?? "Item") as string;
        if (l.kind === "new") {
          finalName = (d?.name ?? finalName ?? "").trim();
          if (finalName.length < 2 || finalName.length > 120) throw new UserError(`${label}: the name must be 2 to 120 characters.`);
          finalPrice = parsePrice(d?.price, finalName);
          finalCat = d?.categoryId ?? (defaultCat[0]?.id as string | undefined) ?? null;
          if (!finalCat) throw new UserError("Create a menu category first.");
          let slug = slugify(finalName);
          const [{ taken }] = await tx`select exists(select 1 from app.menu_items where slug = ${slug}) as taken`;
          if (taken) slug = `${slug}-${randomUUID().slice(0, 6)}`;
          // New dishes start as drafts that need verification: they only appear on the website once an admin publishes them.
          const [item] = await tx`insert into app.menu_items (slug, category_id, name, description, price, status, needs_verification)
                                  values (${slug}, ${finalCat}, ${finalName}, ${l.extracted_description}, ${finalPrice === null ? null : fromCents(finalPrice)}, 'draft', true)
                                  returning id`;
          if (finalPrice !== null) await tx`insert into app.menu_item_price_history (menu_item_id, price, changed_by, reason) values (${item.id}, ${fromCents(finalPrice)}, ${actor.id}, ${reason})`;
          await tx`insert into app.outlet_menu_availability (outlet_id, menu_item_id, is_available, updated_by) values (${imp.outlet_id}, ${item.id}, true, ${actor.id})`;
          // Seen on this outlet's menu only, so not offered at the others until someone says so.
          for (const o of outlets) await tx`insert into app.outlet_menu_availability (outlet_id, menu_item_id, is_available, updated_by) values (${o.id}, ${item.id}, false, ${actor.id})`;
          await tx`update app.menu_import_lines set menu_item_id = ${item.id} where id = ${l.id}`;
          done.created.push(finalName);
        } else if (l.kind === "updated") {
          if (!l.menu_item_id) throw new UserError(`${label}: the matched menu item was deleted. Reject this line.`);
          finalPrice = d?.price !== undefined ? parsePrice(d.price, label) : finalPrice;
          // No price shown/entered: make it available again, keep its price.
          await setOutletItem(tx, { outletId: imp.outlet_id as string, itemId: l.menu_item_id as string, available: true, price: finalPrice === null ? undefined : finalPrice, actor, importId: id, reason });
          (finalPrice !== null ? done.priced : done.available).push(label);
        } else if (l.kind === "removed") {
          if (l.menu_item_id) await setOutletItem(tx, { outletId: imp.outlet_id as string, itemId: l.menu_item_id as string, available: false, actor, importId: id, reason });
          done.unavailable.push(label);
        }
      }
      await tx`update app.menu_import_lines set decision = ${l.kind === "unchanged" ? "reject" : accept ? "accept" : "reject"},
                 final_name = ${finalName}, final_price = ${finalPrice === null ? null : fromCents(finalPrice)}, final_category_id = ${finalCat}
               where id = ${l.id}`;
    }
    const summary = { created: done.created.length, priceChanges: done.priced.length, madeAvailable: done.available.length, madeUnavailable: done.unavailable.length };
    await tx`update app.menu_imports set status = 'applied', reviewed_by = ${actor.id}, reviewed_at = now(), review_note = ${note}, applied_summary = ${tx.json(summary)} where id = ${id}`;
    await auditTx(tx, { actorUserId: actor.id, actorLabel: actor.email, action: "menu_import.apply", resourceType: "menu_import", resourceId: id, metadata: { outlet: imp.outlet_name, ...done } });
    return summary;
  });
}

export async function rejectMenuImport(id: string, note: string | null, actor: Actor) {
  const [r] = await db()`update app.menu_imports set status = 'rejected', reviewed_by = ${actor.id}, reviewed_at = now(), review_note = ${note}
                          where id = ${id} and status in ('uploaded', 'needs_review', 'failed') returning id`;
  if (!r) throw new UserError("This import has already been applied or rejected.");
  await db()`update app.menu_import_lines set decision = 'reject' where import_id = ${id}`;
  await audit({ actorUserId: actor.id, actorLabel: actor.email, action: "menu_import.reject", resourceType: "menu_import", resourceId: id, metadata: { note } });
}
