import "server-only";
import postgres from "postgres";
import { env } from "./env";

// One pooled client per server process (reused across hot reloads in dev).
// All queries use tagged templates => parameterised; never string-concatenate SQL.
type Sql = postgres.Sql<Record<string, unknown>>;
const g = globalThis as unknown as { __a1sql?: Sql };

export function db(): Sql {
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
