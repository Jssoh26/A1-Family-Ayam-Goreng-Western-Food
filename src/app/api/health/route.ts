import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logError } from "@/lib/log";

// Public status check for set-up and monitoring. It reports only whether
// the settings load and the database answers, plus a short error code and
// hint. Never the connection string, user names or the full error text
// (that goes to the server log).
export const dynamic = "force-dynamic";

const HINTS: Record<string, string> = {
  settings: "A required environment variable is missing or invalid; see the 'fields' list.",
  CONNECT_TIMEOUT: "The database did not answer in time: check the host and port in DATABASE_URL.",
  ENOTFOUND: "The database host name in DATABASE_URL does not exist.",
  ECONNREFUSED: "The database host refused the connection: check the port in DATABASE_URL.",
  "28P01": "Wrong database password in DATABASE_URL.",
  "28000": "The database user may not sign in: run the create-app-login step.",
  XX000: "The connection pooler rejected the user: check that the user part is a1_app.<project-ref> and that the host matches Supabase's Connect panel.",
  "3D000": "The database name in DATABASE_URL does not exist (it should be postgres).",
  "42P01": "The database tables are missing: run supabase-setup.sql.",
  "3F000": "The database tables are missing: run supabase-setup.sql.",
  "42501": "The app user lacks permission: run supabase-setup.sql and the create-app-login step.",
  timeout: "The database check took too long.",
};

function fail(code: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    { ok: false, database: "error", code, hint: HINTS[code] ?? "See the server log for details.", ...extra },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  try {
    env();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    // Field names only (e.g. "DATABASE_URL"), never values.
    const fields = [...msg.matchAll(/([A-Z][A-Z0-9_]+):/g)].map((m) => m[1]);
    logError("health.settings", err);
    return fail("settings", { fields });
  }
  try {
    const check = db()`select count(*)::int as n from app.menu_categories`;
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(Object.assign(new Error("health check timed out"), { code: "timeout" })), 12_000));
    await Promise.race([check, timeout]);
    return Response.json({ ok: true, database: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logError("health.database", err);
    const code = String((err as { code?: unknown }).code ?? "unknown").slice(0, 20);
    return fail(code);
  }
}
