import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { getObject } from "@/lib/storage";

export const runtime = "nodejs";

/** Streams a private document to authorised staff only. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await requireApi(req, "documents.view");
  if (s instanceof NextResponse) return s;
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [doc] = await db()`select storage_path, mime_type, doc_no from app.documents where id = ${id} and deleted_at is null`;
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const buf = await getObject(doc.storage_path as string);
  if (!buf) return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  const ext = (doc.mime_type as string) === "application/pdf" ? "pdf" : (doc.mime_type as string) === "image/png" ? "png" : "jpg";
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": doc.mime_type as string,
      "Content-Disposition": `inline; filename="${doc.doc_no}.${ext}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
