#!/usr/bin/env node
// Creates the first administrator account (there is no public sign-up).
//
// Usage:
//   DATABASE_URL=postgres://... node scripts/create-admin.mjs --email owner@example.com --name "Owner Name"
//
// A random temporary password is generated and printed ONCE to this terminal.
// The account is flagged must_change_password, and the first sign-in also
// forces MFA enrolment (admins require MFA). The password is never written to
// the database in plain text or to the audit log.
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "admin" },
  },
});

const email = (values.email ?? "").trim().toLowerCase();
const name = (values.name ?? "").trim();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) {
  console.error('Usage: node scripts/create-admin.mjs --email you@example.com --name "Full Name" [--role admin|staff|user]');
  process.exit(1);
}
if (!["admin", "staff", "user"].includes(values.role)) {
  console.error("--role must be admin, staff or user");
  process.exit(1);
}
const url = process.env.DATABASE_URL ?? process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

// 20 chars from an unambiguous alphabet plus a guaranteed mix of classes.
function tempPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(20);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `${out.slice(0, 5)}-${out.slice(5, 10)}-${out.slice(10, 15)}-${out.slice(15)}#9a`;
}

const ssl = process.env.DATABASE_SSL === "disable" ? false : process.env.DATABASE_SSL === "require" ? "require" : "prefer";
const sql = postgres(url, { max: 1, prepare: false, ssl, onnotice: () => {} });
try {
  const password = tempPassword();
  const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const [user] = await sql.begin(async (tx) => {
    const rows = await tx`
      insert into app.users (email, full_name, password_hash, role_id, status, must_change_password)
      values (${email}, ${name}, ${passwordHash}, ${values.role}, 'active', true)
      on conflict (email) do nothing
      returning id`;
    if (rows.length) {
      await tx`
        insert into app.audit_logs (actor_label, action, resource_type, resource_id, outcome, metadata)
        values ('system:create-admin', 'user.create', 'user', ${rows[0].id}, 'success',
                ${tx.json({ role: values.role, method: "cli" })})`;
    }
    return rows;
  });
  if (!user) {
    console.error(`An account for ${email} already exists. Nothing was changed.`);
    process.exitCode = 2;
  } else {
    console.log(`Created ${values.role} account ${email}.`);
    console.log("");
    console.log(`  Temporary password: ${password}`);
    console.log("");
    console.log("This is shown once. Sign in at /admin/login; you will be asked to set a new");
    console.log("password and (for admins) to enrol an authenticator app.");
  }
} catch (err) {
  console.error("Failed to create account:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
