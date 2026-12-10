#!/usr/bin/env node
// Static check: PREPAREs every SQL tagged template in src/ against a migrated
// database so a wrong column/table name fails in CI instead of at runtime.
// Interpolations become $n parameters; statements whose fragments cannot be
// analysed in isolation (dynamic SQL pieces) only report schema errors.
//
// Usage: MIGRATION_DATABASE_URL=postgres://... node scripts/check-sql.mjs
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const SCHEMA_ERRORS = new Set(["42703", "42P01", "42702", "42704", "42883"]); // column, table, ambiguous, object, function
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../src");

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) yield p;
  }
}

// Extract `tag\`...\`` templates where tag is db(), tx, sql or db()().
function extract(src) {
  const out = [];
  const re = /(?:\bdb\(\)|\btx|\bsql)\s*`/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, text = "", n = 0, depth = 0;
    const line = src.slice(0, m.index).split("\n").length;
    while (i < src.length) {
      const ch = src[i];
      if (ch === "\\") { text += src[i + 1]; i += 2; continue; }
      if (ch === "`") break;
      if (ch === "$" && src[i + 1] === "{") {
        // skip balanced braces (may contain nested templates)
        depth = 1; i += 2;
        let inner = "";
        while (i < src.length && depth > 0) {
          if (src[i] === "{") depth++;
          else if (src[i] === "}") depth--;
          if (depth > 0) inner += src[i];
          i++;
        }
        n++;
        // A nested sql`` fragment or sql(...) helper: mark as dynamic.
        text += /\bsql\s*`|\btx\s*`|\bdb\(\)\s*`|\bsql\(|\btx\(|\bdb\(\)\(/.test(inner) ? ` /*FRAG*/ ` : `$${n}`;
        continue;
      }
      text += ch; i++;
    }
    out.push({ line, text });
    re.lastIndex = i + 1;
  }
  return out;
}

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) { console.error("MIGRATION_DATABASE_URL is not set"); process.exit(1); }
const sql = postgres(url, { max: 1, onnotice: () => {} });
let checked = 0, skipped = 0;
const problems = [];
try {
  for await (const file of walk(root)) {
    const src = await readFile(file, "utf8");
    for (const { line, text } of extract(src)) {
      const stmt = text.trim();
      if (!/^(select|insert|update|delete|with)\b/i.test(stmt) || stmt.includes("/*FRAG*/")) { skipped++; continue; }
      checked++;
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(`prepare chk as ${stmt}`);
          await tx.unsafe("deallocate chk");
        });
      } catch (err) {
        if (SCHEMA_ERRORS.has(err.code)) problems.push(`${path.relative(process.cwd(), file)}:${line}  [${err.code}] ${err.message}`);
      }
    }
  }
} finally {
  await sql.end();
}
console.log(`Checked ${checked} statements (${skipped} dynamic/other skipped).`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("No schema errors found.");
