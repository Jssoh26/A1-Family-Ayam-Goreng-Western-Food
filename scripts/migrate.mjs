#!/usr/bin/env node
// Applies SQL migrations in supabase/migrations in filename order.
// Each migration runs in its own transaction and is recorded (with a
// checksum) in app_meta.schema_migrations. A changed, already-applied file
// aborts the run, so history is never silently rewritten.
//
// Usage: MIGRATION_DATABASE_URL=postgres://owner@host/db node scripts/migrate.mjs [--status]
import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "../supabase/migrations");
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error("MIGRATION_DATABASE_URL is not set (owner/superuser connection used only for migrations).");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  await sql`create schema if not exists app_meta`;
  await sql`create table if not exists app_meta.schema_migrations (
    version text primary key,
    checksum text not null,
    applied_at timestamptz not null default now()
  )`;
  const applied = new Map(
    (await sql`select version, checksum from app_meta.schema_migrations`).map((r) => [r.version, r.checksum]),
  );
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let ran = 0;
  for (const file of files) {
    const body = await readFile(path.join(dir, file), "utf8");
    const checksum = createHash("sha256").update(body).digest("hex");
    const prev = applied.get(file);
    if (prev) {
      if (prev !== checksum) throw new Error(`Migration ${file} was modified after being applied. Create a new migration instead.`);
      continue;
    }
    if (process.argv.includes("--status")) {
      console.log(`pending  ${file}`);
      continue;
    }
    process.stdout.write(`applying ${file} ... `);
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into app_meta.schema_migrations (version, checksum) values (${file}, ${checksum})`;
    });
    console.log("ok");
    ran++;
  }
  console.log(ran ? `${ran} migration(s) applied.` : "Database is up to date.");
} catch (err) {
  console.error("\nMigration failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
