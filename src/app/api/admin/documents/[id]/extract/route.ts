import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin-query";
import { rateLimit } from "@/lib/rate-limit";
import { runExtraction } from "@/lib/ai/run";

export const runtime = "nodejs";
export const maxDuration = 180;

/** Runs AI extraction for one document. Rate-limited per user and globally. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await requireApi(req, "documents.upload");
  if (s instanceof NextResponse) return s;
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await rateLimit(`ai-user:${s.user.id}`, 30, 3600)) || !(await rateLimit("ai-global", 300, 86400))) {
    return NextResponse.json({ error: "AI extraction limit reached. Try again later or enter the details manually." }, { status: 429 });
  }
  const r = await runExtraction(id, { id: s.user.id, email: s.user.email });
  return r.ok ? NextResponse.json(r) : NextResponse.json(r, { status: 422 });
}
