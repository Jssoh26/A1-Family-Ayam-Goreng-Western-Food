import "server-only";
import postgres from "postgres";
import { env } from "./env";

// One pooled client per server process (reused across hot reloads in dev).
// All queries use tagged templates => parameterised; never string-concatenate SQL.
type Sql = postgres.Sql<Record<string, unknown>>;
const g = globalThis as unknown as { __a1sql?: Sql; __a1sqlLastUsed?: number };

// Serverless hosts (Vercel) pause the process between requests. Timers do
// not run while paused, so idle connections are never closed by
// idle_timeout, and the network may drop them silently in the meantime. A
// query written to such a dead socket waits for minutes with no error (seen
// on the live site as a sign-in stuck on "Working…"). So if the client has
// not been used for a while, it is replaced: the old one is closed in the
// background (after up to 30 s for any query still running) and new
// queries get fresh connections. Wall-clock time is used because it keeps
// moving while the process is paused.
export const DB_IDLE_RECYCLE_MS = 30_000;

export function db(): Sql {
  const now = Date.now();
  if (g.__a1sql && g.__a1sqlLastUsed !== undefined && now - g.__a1sqlLastUsed > DB_IDLE_RECYCLE_MS) {
    const old = g.__a1sql;
    g.__a1sql = undefined;
    old.end({ timeout: 30 }).catch(() => {});
  }
  g.__a1sqlLastUsed = now;
  if (!g.__a1sql) {
    const e = env();
    g.__a1sql = postgres(e.DATABASE_URL, {
      max: e.NODE_ENV === "production" ? 5 : 3,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false, // compatible with Supabase transaction pooler (port 6543)
      ssl: e.DATABASE_SSL === "disable" ? false : e.DATABASE_SSL === "require" ? "require" : "prefer",
      connection: { application_name: "a1-web", search_path: "app", timezone: "UTC" },
      onnotice: () => {},
    });
  }
  return g.__a1sql;
}

export type Tx = postgres.TransactionSql<Record<string, unknown>>;
