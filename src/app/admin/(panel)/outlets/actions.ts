"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { auditTx } from "@/lib/audit";
import { ok } from "@/lib/action-result";
import { requireAction } from "@/lib/auth/guard";
import { invalidate } from "@/lib/revalidate";
import { bool, optStr, safeAction, str, UserError } from "@/lib/safe-action";
import { plural, resolveIds, safeBulk } from "@/lib/list";
import { outletFilters } from "@/lib/lists/outlets";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");
const httpsUrl = z.url({ protocol: /^https$/ }).max(500).nullable();

const OutletSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().regex(/^[a-z0-9-]{2,64}$/, "slug may only use a-z, 0-9 and dashes"),
  coffeeshopName: z.string().trim().max(120).nullable(),
  addressLine: z.string().trim().max(200).nullable(),
  unitNo: z.string().trim().max(30).nullable(),
  postalCode: z.string().regex(/^\d{6}$/, "Singapore postal codes have 6 digits").nullable(),
  latitude: z.coerce.number().min(1.1).max(1.5).nullable(),
  longitude: z.coerce.number().min(103.5).max(104.1).nullable(),
  phone: z.string().trim().max(30).nullable(),
  hoursNote: z.string().trim().max(200).nullable(),
  googleMapsUrl: httpsUrl, googleBusinessUrl: httpsUrl,
  googlePlaceId: z.string().trim().max(200).nullable(),
  status: z.enum(["pending_verification", "active", "inactive", "archived"]),
  internalNotes: z.string().trim().max(1000).nullable(),
  displayOrder: z.coerce.number().int().min(0).max(999),
  hours: z.array(z.object({ day: z.number().int().min(0).max(6), open: time.nullable(), close: time.nullable(), closed: z.boolean() })
    .refine((h) => h.closed || (h.open && h.close), { message: "each open day needs opening and closing times" })).length(7),
});

function parse(fd: FormData) {
  const n = (k: string) => (str(fd, k) === "" ? null : str(fd, k));
  return OutletSchema.parse({
    name: str(fd, "name"), slug: str(fd, "slug") || str(fd, "name").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60),
    coffeeshopName: optStr(fd, "coffeeshop_name"), addressLine: optStr(fd, "address_line"), unitNo: optStr(fd, "unit_no"),
    postalCode: optStr(fd, "postal_code"), latitude: n("latitude"), longitude: n("longitude"), phone: optStr(fd, "phone"),
    hoursNote: optStr(fd, "hours_note"), googleMapsUrl: optStr(fd, "google_maps_url"), googleBusinessUrl: optStr(fd, "google_business_url"),
    googlePlaceId: optStr(fd, "google_place_id"), status: str(fd, "status"), internalNotes: optStr(fd, "internal_notes"),
    displayOrder: str(fd, "display_order") || "0",
    hours: Array.from({ length: 7 }, (_, d) => ({ day: d, open: optStr(fd, `open_${d}`), close: optStr(fd, `close_${d}`), closed: bool(fd, `closed_${d}`) })),
  });
}

export const saveOutletAction = safeAction("outlets.save", async (fd) => {
  const s = await requireAction("outlets.manage");
  const id = optStr(fd, "id");
  if (id) z.uuid().parse(id);
  const v = parse(fd);
  if (v.status === "active" && (!v.addressLine || !v.postalCode)) throw new UserError("An outlet can only be shown publicly (active) once its address and postal code are confirmed.");
  if (v.status === "active" && !bool(fd, "owner_confirmed")) throw new UserError("Tick “The owner has confirmed these details” before making the outlet public.");
  const hours = db().json(v.hours as never);
  const newId = await db().begin(async (tx) => {
    let rowId = id;
    if (id) {
      const [before] = await tx`select status from app.outlets where id = ${id} for update`;
      if (!before) throw new UserError("Outlet not found.");
      await tx`update app.outlets set name = ${v.name}, slug = ${v.slug}, coffeeshop_name = ${v.coffeeshopName}, address_line = ${v.addressLine}, unit_no = ${v.unitNo},
                 postal_code = ${v.postalCode}, latitude = ${v.latitude}, longitude = ${v.longitude}, phone = ${v.phone}, opening_hours = ${hours},
                 hours_note = ${v.hoursNote}, google_maps_url = ${v.googleMapsUrl}, google_business_url = ${v.googleBusinessUrl}, google_place_id = ${v.googlePlaceId},
                 status = ${v.status}, internal_notes = ${v.internalNotes}, display_order = ${v.displayOrder},
                 verified_at = case when ${v.status} = 'active' and status <> 'active' then now() else verified_at end,
                 verified_by = case when ${v.status} = 'active' and status <> 'active' then ${s.user.id}::uuid else verified_by end
               where id = ${id}`;
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "outlets.update", resourceType: "outlet", resourceId: id, metadata: { name: v.name, status_from: before.status, status_to: v.status } });
    } else {
      const [row] = await tx`
        insert into app.outlets (name, slug, coffeeshop_name, address_line, unit_no, postal_code, latitude, longitude, phone, opening_hours, hours_note,
                                 google_maps_url, google_business_url, google_place_id, status, internal_notes, display_order, verified_at, verified_by)
        values (${v.name}, ${v.slug}, ${v.coffeeshopName}, ${v.addressLine}, ${v.unitNo}, ${v.postalCode}, ${v.latitude}, ${v.longitude}, ${v.phone}, ${hours}, ${v.hoursNote},
                ${v.googleMapsUrl}, ${v.googleBusinessUrl}, ${v.googlePlaceId}, ${v.status}, ${v.internalNotes}, ${v.displayOrder},
                ${v.status === "active" ? new Date() : null}, ${v.status === "active" ? s.user.id : null})
        returning id`;
      rowId = row.id as string;
      await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: "outlets.create", resourceType: "outlet", resourceId: rowId, metadata: { name: v.name, status: v.status } });
    }
    return rowId!;
  });
  invalidate("outlets", "menu");
  if (!id && fd.get("_from") === "list") return ok(`Outlet "${v.name}" added.`, { href: `/admin/outlets/${newId}`, hrefLabel: "Open" });
  if (!id) redirect(`/admin/outlets/${newId}`);
  return ok("Outlet saved.");
});

/** Row/bulk actions. "Delete" archives: sales, expenses and menu availability keep pointing at the outlet. */
export const outletBulkAction = safeBulk("outlets", async (input) => {
  const s = await requireAction("outlets.manage");
  const op = z.enum(["inactive", "archive", "pending"]).parse(input.op);
  const sql = db();
  const ids = await resolveIds(input, (sp, limit) => sql`select o.id from app.outlets o where ${outletFilters(sql, sp).where} limit ${limit}`);
  const status = op === "archive" ? "archived" : op === "pending" ? "pending_verification" : "inactive";
  const n = await sql.begin(async (tx) => {
    const rows = await tx`update app.outlets set status = ${status} where id = any(${ids}::uuid[]) and status <> ${status} returning id, name`;
    await auditTx(tx, { actorUserId: s.user.id, actorLabel: s.user.email, action: `outlets.bulk_${op}`, resourceType: "outlet", metadata: { status, ids: rows.map((r) => r.id), names: rows.map((r) => r.name) } });
    return rows.length;
  });
  invalidate("outlets", "menu");
  return ok(`${plural(n, "outlet")} ${op === "archive" ? "archived" : op === "pending" ? "moved back to pending verification" : "hidden from the website"}.`);
});
