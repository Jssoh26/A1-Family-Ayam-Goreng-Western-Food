import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { requireApi } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { DOC_HINTS, storeDocument, type DocHint } from "@/lib/documents";
import { logError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Upload a receipt/report (multipart field "file"). Never processed automatically beyond storage. */
export async function POST(req: Request) {
  const s = await requireApi(req, "documents.upload");
  if (s instanceof NextResponse) return s;
  if (!(await rateLimit(`upload:${s.user.id}`, 60, 3600))) return NextResponse.json({ error: "Upload limit reached. Try again later." }, { status: 429 });
  try {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file received." }, { status: 400 });
    const hintRaw = String(fd.get("hint") ?? "");
    const hint = (DOC_HINTS as readonly string[]).includes(hintRaw) ? (hintRaw as DocHint) : null;
    const outletRaw = fd.get("outlet_id");
    const outletId = isUuid(outletRaw) ? outletRaw : null;
    const r = await storeDocument(file, { userId: s.user.id, outletId, hint });
    if (!r.ok) {
      await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "documents.upload", outcome: "failure", metadata: { reason: r.error.slice(0, 120) } });
      return NextResponse.json({ error: r.error, duplicateId: r.duplicateId }, { status: r.duplicateId ? 409 : 400 });
    }
    await audit({ actorUserId: s.user.id, actorLabel: s.user.email, action: "documents.upload", resourceType: "document", resourceId: r.id, metadata: { doc_no: r.docNo, size: file.size } });
    return NextResponse.json({ id: r.id, docNo: r.docNo }, { status: 201 });
  } catch (err) {
    logError("documents.upload", err);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
