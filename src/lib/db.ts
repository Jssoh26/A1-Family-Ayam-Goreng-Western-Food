import "server-only";
import postgres from "postgres";
import { env } from "./env";

// One pooled client per server process (reused across hot reloads in dev).
// All queries use tagged templates => parameterised; never string-concatenate SQL.
export type Sql = postgres.Sql<Record<string, unknown>>;
const g = globalThis as unknown as { __a1sql?: Sql };

export function db(): Sql {
  if (!g.__a1sql) {
    const e = env();
    g.__a1sql = postgres(e.DATABASE_URL, {
      max: e.NODE_ENV === "production" ? 5 : 3,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false, // compatible with Supabase transaction pooler (port 6543)
      // Supabase's pooler (Supavisor before 2.10) hangs on pipelined queries
      // in transaction mode: answers never arrive and every later query
      // waits forever (seen live: admin pages stuck loading). Send one query
      // at a time per connection.
      max_pipeline: 1,
      // Backstop: a query that gets no answer is cancelled and rejects with
      // QUERY_TIMEOUT (and the connection is replaced) instead of hanging.
      query_timeout: 30,
      ssl: e.DATABASE_SSL === "disable" ? false : e.DATABASE_SSL === "require" ? "require" : "prefer",
      connection: { application_name: "a1-web", search_path: "app", timezone: "UTC" },
      onnotice: () => {},
    });
  }
  return g.__a1sql;
}

export type Tx = postgres.TransactionSql<Record<string, unknown>>;
