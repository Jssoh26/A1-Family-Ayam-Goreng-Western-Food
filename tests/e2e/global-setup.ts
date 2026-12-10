import { testDb } from "./helpers";

// Each run starts with empty rate-limit buckets so repeated local runs are not
// throttled by the (intentional) per-IP login limit. Test database only.
export default async function globalSetup() {
  const sql = testDb();
  try {
    await sql`delete from app.rate_limits`;
  } finally {
    await sql.end();
  }
}
