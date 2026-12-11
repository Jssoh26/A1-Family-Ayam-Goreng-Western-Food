// Regression guard: Supabase's transaction pooler hangs on pipelined queries,
// which left the live admin pages loading forever. Keep pipelining off and a
// query timeout on.
import { expect, it } from "vitest";
import { db } from "@/lib/db";

it("database client sends one query at a time and has a query timeout", async () => {
  const sql = db();
  expect(sql.options.max_pipeline).toBe(1);
  expect(sql.options.query_timeout).toBeGreaterThan(0);
  const rows = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((n) => sql`select ${n}::int as n`));
  expect(rows.map((r) => r[0].n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});
