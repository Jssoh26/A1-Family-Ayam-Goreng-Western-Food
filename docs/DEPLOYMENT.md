# Deployment

The recommended set-up is **Supabase** (Postgres + private Storage, Singapore region) with **Vercel** (Next.js hosting and the daily cron). Any Node 22 host that runs `next start` works too.

## 1. Supabase project

1. Create a project. Choose the **Singapore (ap-southeast-1)** region so data stays close to customers and the business, and set a strong database password.
2. In **Project Settings → Database → Connection string**, note:
   - the **Session pooler** URI (port 5432), used for migrations as user `postgres.<project-ref>`;
   - the **Transaction pooler** URI (port 6543), used by the app. The app sets `prepare: false`, so it works with the transaction pooler.

   Direct connections (`db.<ref>.supabase.co`) are IPv6-only on many plans, so serverless hosts should use the pooler.
3. **Apply the migrations** from your machine:

```bash
MIGRATION_DATABASE_URL='postgres://postgres.<ref>:<db-password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres' npm run migrate
```

4. **Give the runtime role a password.** Use a long random value, and run this in the SQL editor or with `psql`:

```sql
alter role a1_app with login password '<long-random-password>';
```

The app connects as `postgres://a1_app.<ref>:<that-password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres` with `DATABASE_SSL=require`. Never give the app the `postgres` password or the service-role key as its database user.

5. **Storage:** create a bucket named `a1-private` with **Public bucket OFF**. The app reaches it only from the server using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Receipts go under `private/…`; menu photos go under `public/…` and are served through the app's `/media/*` route, never through a public bucket URL.
6. Leave the `app` schema **out** of the API's "Exposed schemas" (the default). The migrations also revoke every privilege from `anon` and `authenticated`.

Verify with the SQL editor (this should return 0 rows):

```sql
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' and not relrowsecurity;
```

## 2. Environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production). `.env.example` lists them all with placeholders.

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `a1_app` via the transaction pooler (above) |
| `DATABASE_SSL` | yes | `require` |
| `SITE_URL` | yes | e.g. `https://www.yourdomain.sg`. Used for canonical URLs, the sitemap, OG tags and the CSRF origin check. |
| `APP_ENCRYPTION_KEY` | yes | 32 random bytes, base64. **Back it up:** losing it disables every user's MFA (they would need to re-enrol). |
| `CRON_SECRET` | yes | A random string. Vercel sends it to `/api/cron/maintenance`. |
| `STORAGE_DRIVER` | yes | `supabase` in production (`local` writes to disk and is for development only) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | yes | Server-only. Never prefix with `NEXT_PUBLIC_`. |
| `ANTHROPIC_API_KEY` | optional | Turns on AI receipt reading. `ANTHROPIC_MODEL` defaults to `claude-opus-5-5`. |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ENQUIRY_NOTIFY_EMAIL` | optional | Invite and reset emails, plus enquiry notifications. Without them, admins copy links from the screen. |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | optional | Cloudflare Turnstile on the contact form |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | optional | Embedded map on Outlets. Restrict it by HTTP referrer to your domain. Without it, "Get directions" links still work. |

`MIGRATION_DATABASE_URL` is **not** needed by the running app. Keep it on your machine or in CI only.

## 3. Vercel

1. Import the GitHub repository. The framework is detected as Next.js, and the build command is `next build`.
2. Add the environment variables, then deploy.
3. `vercel.json` schedules `/api/cron/maintenance` daily at 19:30 UTC (03:30 Singapore time) for retention clean-up. It authenticates with `CRON_SECRET`.
4. Add your domain and set `SITE_URL` to it.

Platform limits to check against your Vercel plan:

- **Request body size.** Vercel functions accept request bodies up to about 4.5 MB. Receipts and menu photos larger than that will be refused by the platform before reaching the app. Set **Settings → Maximum upload size** to 4 MB, or ask staff to send smaller photos.
- **Function duration.** AI extraction (`/api/admin/documents/[id]/extract`) declares `maxDuration = 180` seconds. If your plan allows less, lower it. Most receipts finish well within a minute.

## 4. First administrator

Run this from your machine against production. It uses the `a1_app` connection string; quote it because it contains special characters.

```bash
DATABASE_URL='postgres://a1_app.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres' DATABASE_SSL=require npm run create-admin -- --email owner@yourdomain.sg --name "Owner Name"
```

The temporary password is printed once. Sign in at `https://<domain>/admin`, enrol the authenticator app, save the recovery codes and set your own password. Then create staff accounts from **Users & roles**.

## 5. After first deploy (owner checklist)

- [ ] **Outlets:** confirm which address(es) are current, then activate them (pending outlets are hidden).
- [ ] **Menu:** check the 31 transcribed items, enter prices and costs, and add real food photos.
- [ ] **Settings:** contact phone and email, GST registration, COGS method.
- [ ] **Content:** fill in the founder story placeholders; verify timeline entries before publishing.
- [ ] **Google Business Profile:** add its link to each outlet. Only add genuine reviews with their links.
- [ ] Confirm the partnership entity type with ACRA records (currently "subject to verification").
- [ ] Optional: email (Resend), Turnstile, Maps key, AI key.

## Updating

Run these in order:

1. `npm run migrate` against production (new migrations only; already-applied files are verified by checksum).
2. Deploy the new code. Migrations are written to be additive so the old code keeps working during the deploy.

## Backups and recovery

- Supabase takes daily backups on paid plans, with point-in-time recovery as an add-on. Check what your plan includes.
- Also export periodically from the admin (Sales, Expenses, Audit log → CSV/Excel), and keep `APP_ENCRYPTION_KEY` in a password manager.

## Running tests before a release

```bash
npm run lint && npm run typecheck && npm test
```

These need a local, migrated Postgres configured in `.env.local` (never production):

```bash
npm run test:integration
```

```bash
node scripts/check-sql.mjs
```

```bash
npm run build && npm run test:e2e
```
