import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { getObject } from "@/lib/storage";

export const runtime = "nodejs";

/** Streams a stored menu screenshot to staff who can manage the menu. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await requireApi(req, "menu.manage");
  if (s instanceof NextResponse) return s;
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [imp] = await db()`select storage_path, mime_type from app.menu_imports where id = ${id}`;
  if (!imp) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const buf = await getObject(imp.storage_path as string);
  if (!buf) return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": imp.mime_type as string,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
