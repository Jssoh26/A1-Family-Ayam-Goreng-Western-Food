# A1 Family Ayam Goreng & Western Food — website and admin platform

> *A Taste of the Good Old Days. Made for Today.*

One Next.js application that serves:

- **The public website**: home, our story, a database-driven menu, outlets with map and directions, promotions, reviews, contact, and the legal pages.
- **A secure admin platform at `/admin`**: financial dashboard, sales, expenses, AI receipt import, menu, outlets, promotions, content, reviews, enquiries, users and roles, audit log, security overview, and settings.

Both halves share one PostgreSQL database (Supabase in production) through a single server-side data layer. The browser never talks to the database directly.

**New here, or a future Claude session?** Read [`handover.md`](handover.md) first: the current state, decisions, failed attempts, test results and open issues. Then [`PROJECT_LOG.md`](PROJECT_LOG.md), the history of every round.

| Document | What it covers |
|---|---|
| [`handover.md`](handover.md) | Where the project stands now. Kept up to date with every piece of work |
| [`PROJECT_LOG.md`](PROJECT_LOG.md) | The log: history, decisions, every round's entry |
| [`docs/MOTION.md`](docs/MOTION.md) | Every animation and the 3D burger: why it is there, how it works, how to add one |
| [`SECURITY.md`](SECURITY.md) | Security model, controls, known limitations |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | Tables, invariants, triggers, roles |
| [`docs/ADMIN_GUIDE.md`](docs/ADMIN_GUIDE.md) | How the owner and staff use the admin; financial definitions |
| [`docs/PRIVACY_GUIDE.md`](docs/PRIVACY_GUIDE.md) | What to do when someone asks about their data, or if data may have leaked |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Supabase + Vercel set-up, environment variables, first admin |
| [`.env.example`](.env.example) | Every environment variable, with placeholders only |

## Stack

- Next.js 16 (App Router, Server Components, Server Actions, `src/proxy.ts`), React 19, TypeScript, Tailwind CSS 4.
- PostgreSQL via [`postgres`](https://github.com/porsager/postgres) (parameterised tagged templates only). Schema `app`, row-level security on, and a restricted runtime role `a1_app`.
- Supabase: Postgres plus a private Storage bucket. Supabase Auth is **not** used; authentication is custom and server-side (Argon2id, server-side sessions, TOTP MFA).
- Anthropic Claude (server-side only) reads receipts. A human must review and approve every extraction.
- Testing: Vitest (unit and DB integration) and Playwright (end-to-end and security).

Dependencies are deliberately few: `@anthropic-ai/sdk`, `@node-rs/argon2`, `exceljs` (Excel export), `postgres`, `zod`, `server-only`, `leaflet` (outlet map), and for the 3D burger on the home page `three`, `@react-three/fiber`, `@react-three/drei`, `gsap` and `@gsap/react`. Charts are hand-written SVG.

## Quick start (local)

Requirements: Node 22+ and PostgreSQL 15+ (local or Docker).

1. Install dependencies:

```bash
npm install
```

2. Create the local env file:

```bash
cp .env.example .env.local
```

3. Edit `.env.local`:
   - `DATABASE_URL=postgres://a1_app:devpassword@127.0.0.1:5432/a1dev`, with `DATABASE_SSL=disable`
   - `MIGRATION_DATABASE_URL=postgres://postgres@127.0.0.1:5432/a1dev`
   - `APP_ENCRYPTION_KEY`: generate a value with the command in the file.

4. Create the database, apply migrations, and give the app role a password:

```bash
createdb a1dev
```

```bash
npm run migrate
```

```bash
psql a1dev -c "alter role a1_app with login password 'devpassword'"
```

5. Create the first administrator. A temporary password is printed once.

```bash
npm run create-admin -- --email you@example.com --name "Your Name"
```

6. Start the dev server:

```bash
npm run dev
```

Open http://localhost:3000 for the site and http://localhost:3000/admin for the admin. On first sign-in you will enrol an authenticator app and then replace the temporary password.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit` |
| `npm run migrate` | Apply `supabase/migrations/*.sql` in order. Checksummed; edits to applied files are refused. |
| `npm run create-admin -- --email … --name …` | Create an account from the command line (there is no public sign-up) |
| `npm test` | Unit tests (pure logic: money, periods, finance, promotions, TOTP, password policy, CSV, AI validation) |
| `npm run test:integration` | DB tests against the **local** database: RLS, immutable audit log, price snapshots, atomic redemption |
| `npm run test:e2e` | Playwright against `next start` on port 3100: auth/MFA flow, every admin page, RBAC, CSRF, uploads, headers |
| `node scripts/check-sql.mjs` | PREPAREs every SQL statement in `src/` against the migrated schema to catch wrong column/table names |

The integration and e2e tests create users and records. They refuse to run against a `supabase.co` database. Run `npm run build` before `npm run test:e2e`.

## Project layout

```
src/
  app/[lang]/        public pages in four languages (Server Components; data from src/lib/public-data.ts)
  app/admin/(auth)/  login, MFA, password reset/invite, forced password change, MFA enrolment
  app/admin/(panel)/ admin modules; each has page.tsx + actions.ts (Server Actions)
  app/api/admin/     uploads, document files, AI extraction, CSV/XLSX export (all permission-checked)
  app/api/events     consented, anonymous analytics events
  app/api/cron/      retention clean-up (Bearer CRON_SECRET)
  components/        ui/ (shared primitives), site/ (public; the 3D burger is in site/burger3d/), admin/ (admin)
  lib/               data access, auth, finance, promotions, AI, storage, validation
  proxy.ts           CSP nonce + optimistic /admin redirect (not a security boundary)
supabase/migrations/ SQL migrations (schema, RLS, triggers, reference data)
scripts/             migrate, create-admin, check-sql
tests/               unit/, integration/, e2e/
```

## What is real vs. placeholder

- **Menu**: 48 published dishes: 31 transcribed from the owner's menu-board photos and 17 added from the owner's dish photos. The repository contains **no prices** for them (the site shows "Ask at stall") and flags them `needs_verification` until an admin enters real prices and costs. 24 dishes come with a photo from the owner's menu boards, labelled "Illustrative photo"; the others say "Photo coming soon". The two menu-board photos are the owner's own.
- **Outlets**: Blk 477 Tampines Street 43 #01-192 and 325 Ubi Avenue 1 #01-705 are shown, with the addresses and hours the owner confirmed in December 2026. A historical address (Blk 406 Tampines St 41, Everyday Come Coffeeshop #01-06) is stored as `pending_verification` and is **not shown**.
- **Reviews**: none. There are no fabricated reviews. Admins can add genuine ones with a source link (or a permission note for testimonials).
- **Business facts**: UEN 52930349C, registered 10 Oct 2000. The site says "Registered in Singapore since 2000", and years in business are computed. The registered address is not published.
- **Press**: Tidbits and the 2012 AHAT blog review are linked as "As featured in", with no copied content.
