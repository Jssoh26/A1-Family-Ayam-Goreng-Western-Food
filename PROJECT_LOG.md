# PROJECT LOG: A1 Family website and admin platform

> **Read [`handover.md`](handover.md) first** (since 25 December 2026): it holds the current state, the open issues and the next steps. This file is the history: what was built in every round, why it was built that way, and what was verified at the time. Append a dated entry at the bottom whenever you make significant changes.
>
> Sections 1 to 8 were written on 10 December 2026. Where something has changed since, the line says so, or a later entry in section 9 does.

## 1. What this project is

A production-quality customer website and internal business platform for **A1 Family Ayam Goreng & Western Food**, a Singapore kopitiam Western-food stall.

- Motto: *"A Taste of the Good Old Days. Made for Today."*
- Supporting line: *"Old-School Western. Heart of Singapore."*

One Next.js app serves both the public site and `/admin`. They share one PostgreSQL database (Supabase in production) through server-side code only.

The owner plans a **mobile app later**. Section 7 explains how to reuse this backend.

## 2. Verified business facts (do not invent others)

| Fact | Value | Source / status |
|---|---|---|
| Name | A1 Family Ayam Goreng & Western Food | Owner |
| UEN | 52930349C | Owner-provided ACRA info |
| Registered | 10 Oct 2000 | ACRA. Site says "Registered in Singapore since 2000" and computes years dynamically. |
| Entity type | Partnership | **Subject to verification** (setting `business.entity_type`) |
| Status | Live | ACRA |
| Registered address | — | **Deliberately not published** |
| Historical outlet 1 | Blk 477 Tampines St 43 #01-192 | At first unverified and hidden. **Since 11 Dec 2026: confirmed by the owner with its hours, and shown** (migration `20261211000002_outlets_hours.sql`). |
| Outlet | 325 Ubi Ave 1 #01-705 | **Confirmed by the owner with its hours on 11 Dec 2026, and shown** (same migration). |
| Historical outlet 2 | Blk 406 Tampines St 41, Everyday Come Coffeeshop #01-06 | **Unverified as current.** Seeded `pending_verification`, hidden publicly. |
| Press | Tidbits (2019) https://tidbitsmag.com/western-food-stalls/ ; AHAT blog (8 Dec 2012) https://ahat247.wordpress.com/2012/12/08/a1-family-ayam-goreng-western-food-everyday-come-coffeeshop/ | Linked only; content not copied |
| Social | Instagram https://www.instagram.com/a1_family_ayam_goreng/ ; Facebook https://www.facebook.com/a1familyayamgoreng477/ | Linked; nothing scraped. Since 11 Dec 2026 one chosen Instagram post is also shown through Instagram's official embed. |
| Menu | 31 items transcribed from the owner's two menu-board photos (`public/brand/menu-board-*.jpg`) | **Prices not entered.** The photos were not legible enough to read prices reliably. Items are published as "Ask at stall" with `needs_verification = true`. Since 14 Dec 2026 there are 48 published dishes: 17 were added from the owner's dish photos (`docs/ASSETS.md`). |
| Halal / food-safety certifications | none claimed | Do not claim any unless verified |
| Reviews | none seeded | Never fabricate. Admins add genuine ones with a source link or permission note. |

The owner said (2nd message): *"the admin can populate the backend, you are free to use any placeholder item/image in the mean time."* As a result, the menu uses text-only placeholders, and food photos are left empty. There are no stock or AI images presented as the real food.

## 3. Architecture and key decisions (with reasons)

| Decision | Why |
|---|---|
| **Next.js 16 App Router**, Server Components + Server Actions; `src/proxy.ts` (Next 16's renamed middleware) | One deployable for site + admin; no client-side DB access; first-class server mutations |
| **postgres.js direct to Postgres as restricted role `a1_app`**, not supabase-js from the browser | Guarantees the browser can never hit the DB; RLS + grants give a second layer; `prepare:false` for Supabase's transaction pooler |
| **Custom auth** (Argon2id, server sessions, TOTP), not Supabase Auth | The brief needed admin-only account creation, enforced MFA for admins, forced password change, lockout, an immutable audit trail and no tokens in localStorage, all enforced server-side. Supabase Auth would have put JWTs in the browser and split the user model. |
| **Supabase used for Postgres + private Storage only** | Storage is reached server-side with the service-role key (never in the browser) |
| **Money as integer cents** in JS, `numeric(12,2)` in SQL | No float errors; DB CHECK constraints re-verify totals |
| **Sale lines snapshot price and cost**; price and cost history tables | "Price changes never alter past transactions" |
| **Corrections void and re-record**; adjustments are separate signed rows; DB trigger blocks editing financial fields | Original records are preserved; history can be audited |
| **"Incomplete data" instead of a profit figure** when any sale lacks a cost | Avoids misleading financials |
| **Two COGS methods** (item-cost default, purchases); ingredient purchases are shown separately under item-cost | Prevents double counting |
| **AI extraction**: `claude-opus-5-5`, `beta.messages.parse` with a Zod schema, no tools, server-only, a document-is-data system prompt, deterministic validation, human approval always | Brief: never auto-approve; documents are untrusted |
| **Audit log append-only** at the DB level (grant + trigger for every role) | "Audit logs must not be editable or deletable…" |
| **Consent-gated, anonymous analytics** (no cookies) | PDPA; clicks never presented as purchases |
| **Charts are hand-written SVG**, colour-blind-validated blue `#257de0` / orange `#f47230` (the brand palette failed a CVD check), single axis, tooltips, table view | No chart dependency; accessible |
| **No QR library** for MFA set-up (otpauth link + setup key instead) | Avoids an unnecessary dependency |
| `revalidateTag(tag, { expire: 0 })` through the `invalidate()` helper (`src/lib/revalidate.ts`); public data cached with `unstable_cache` + tags | Next 16 API; admin edits show up immediately |
| Root layout reads `headers()` (nonce CSP), so pages render dynamically | A strict nonce-based CSP needs a per-request nonce |

### Important Next.js 16 specifics (read `node_modules/next/dist/docs/` before changing framework code)

- Middleware is `src/proxy.ts`, exporting `proxy`.
- `revalidateTag` requires a second argument.
- `experimental.serverActions.bodySizeLimit = "11mb"` is set for uploads.
- Setting a cookie inside a Server Action makes the router re-render the current page. That caused a bug (fixed 2026-12-10): the MFA set-up page redirected away before showing the recovery codes. Pages that show one-time secrets after an action must keep rendering the same client component.

## 4. Map of the code

- `src/lib/`:
  - auth: `auth/{session,login,guard,password,password-policy,totp,tokens,permissions}.ts`
  - money and finance: `money.ts`, `periods.ts`, `finance-calc.ts` (pure), `finance.ts` (queries)
  - business data: `sales.ts`, `expenses.ts`, `documents.ts`, `promotions-calc.ts` (pure), `promotions.ts` (locked redemption), `public-data.ts`, `content.ts`, `settings.ts`
  - AI: `ai/{schema,extract,validate,run}.ts`
  - infrastructure: `storage.ts` (local/supabase + magic-byte validation), `audit.ts`, `rate-limit.ts`, `crypto.ts`, `env.ts`, `export.ts` (CSV/XLSX), `safe-action.ts`
- `src/app/(site)/`: public pages.
- `src/app/admin/(auth)/`: sign-in, MFA, reset, invite, forced password change, MFA set-up.
- `src/app/admin/(panel)/<module>/`: `page.tsx` + `actions.ts` for dashboard, analytics, sales, expenses, receipts, menu, outlets, promotions, enquiries, content, reviews, users, audit-logs, security, settings, account.
- `src/app/api/admin/`: documents (upload, file, extract) and export. `src/app/api/events` (analytics). `src/app/api/cron/maintenance`.
- `supabase/migrations/`: schema (see `docs/DATABASE_SCHEMA.md`).
- `scripts/`: `migrate.mjs`, `create-admin.mjs`, `check-sql.mjs`.
- `tests/`: `unit/` (Vitest), `integration/` (Vitest against local Postgres), `e2e/` (Playwright).

## 5. Verification status (what has actually been run)

**2026-12-10.** All run in the build container, against PostgreSQL 16 locally (`a1dev`) and a production build (`next build` + `next start`).

| Check | Result |
|---|---|
| `tsc --noEmit` | pass |
| `eslint .` | pass (0 problems) |
| `next build` | pass (71 routes) |
| `node scripts/check-sql.mjs` (PREPAREs 258 SQL statements against the schema) | pass. It first found **6 real bugs** (audit queries used `created_at` instead of `occurred_at`; a missing `expense_categories.description` column), which were fixed. |
| `npm test` (Vitest unit) | **84/84 pass**. Covers money, periods, finance definitions, promotions, TOTP RFC vector, password policy, audit redaction, CSV injection, AI validation. It found a real bug: `toCents("17,00.5")` was accepted as $1,700.50. Fixed: thousands separators must be correctly placed. |
| `npm run test:integration` (as `a1_app`) | **12/12 pass**. Covers RLS on every table, no PUBLIC grants, append-only audit log, sales immutability, price-history isolation, 10-way concurrent redemption with limit 1 producing exactly 1, phone stored as a hash. |
| `npm run test:e2e` (Playwright, Chromium) | **32/32 pass**. Covers MFA-first then password-change onboarding, TOTP and single-use recovery codes, all 24 admin pages render with noindex, manual sale with server-side totals, logout, unauthenticated redirects and 401s, CSRF 403s, staff RBAC 403s with audit, upload spoofing/SVG rejected, lockout, security headers, public pages/SEO/404/consent. It found a real bug: recovery codes were never displayed after MFA enrolment. Fixed. |

**Not verified here:**

- A real Supabase project. The API host was blocked in the build environment, so deployment steps are documented but were not executed.
- A live Claude API call. No key was available: the extraction code path, schema and validation are unit-tested, but the network call itself was not exercised.
- Email sending (Resend), Turnstile and the Google Maps embed (all optional, all off without keys).
- Real mobile devices. Layouts were built mobile-first but tested only in desktop Chromium.

## 6. Open items and next steps

### Owner

1. Confirm which outlet address(es) are current, then activate them in the admin.
2. Enter menu prices and costs, verify the transcribed names, and upload real food photos.
3. Fill in the founder story placeholders in Content; verify timeline entries.
4. Confirm the entity type (Partnership) against the latest ACRA profile.
5. Decide on optional services: email, Turnstile, Maps key, AI key.

### Engineering

1. Deploy (`docs/DEPLOYMENT.md`). On Vercel, set the max upload size to 4 MB (platform body limit).
2. Experiments: wire variant assignment into public pages. The schema and admin exist; nothing is shown to visitors yet.
3. Automatic deletion of documents past `retention_until`. Currently it is only recorded.
4. Optional: QR code on MFA set-up; image compression before upload; POS import (`source = 'pos_import'` is reserved).
5. Re-run `node scripts/check-sql.mjs` after any SQL change. It catches column and table typos that TypeScript cannot.

## 7. For the future mobile app

- **Reuse the database and business logic, not the cookie sessions.**
  - Add a versioned JSON API under `src/app/api/v1/` that reuses the pure modules: `finance-calc`, `promotions-calc`, `money`, `periods`, `ai/validate`.
  - Reuse the data functions in `src/lib/*` as well.
- **Auth for the app:**
  - Add a token flow (short-lived access tokens plus rotating refresh tokens stored hashed, like `user_sessions`), kept in the platform secure store. Never AsyncStorage/localStorage.
  - Keep MFA.
  - Enforce the same permission checks: write a `requireBearer(req, perm)` equivalent of `requireApi`.
- **Customer-facing features** (the `user` role exists but has no access today) should get their own permission set. Never reuse staff permissions.
- **Public data** (menu, outlets, promotions, content) is already shaped for an API by `src/lib/public-data.ts`.

## 8. Conventions for whoever continues

- Never invent business facts, prices, reviews or financial data. Ask the owner.
- Every mutation must:
  - call `requireAction(permission)` (or `requireApi` in route handlers);
  - validate its input with Zod;
  - run multi-step writes in `db().begin()`;
  - call `auditTx` or `audit`;
  - call `invalidate(...)` for public data.
- Never edit an applied migration; add a new one, and give new tables RLS + the `a1_app` policy + grants.
- Never expose secrets to the client (`NEXT_PUBLIC_` only for genuinely public keys). Never log credentials.
- Run the full check list in `docs/DEPLOYMENT.md` § "Running tests before a release" and record results here. Don't claim a test passes unless it was run.
- Commits end with the co-author trailer used in this repository's history.

## 9. Change log

### 2026-12-10: initial build (Claude Code session)

- Built the whole public site, the admin platform (16 modules), the database (5 migrations), the auth and security layer, AI receipt import, exports, documentation and three test suites.
- Bugs found by testing and fixed the same day:
  - MFA recovery codes not shown after enrolment;
  - wrong audit-log column in 3 queries;
  - missing `expense_categories.description`;
  - lenient thousands-separator parsing;
  - React lint errors (setState in effects).
- Delivery status at the end of the session: see the final report in the conversation and the git history.

### 2026-12-11: browser-only Supabase set-up

- Added `supabase/setup/supabase-setup.sql`, generated by `scripts/build-setup-sql.mjs`. It contains all migrations plus `app_meta.schema_migrations` rows with matching checksums and the private bucket, so the owner can set up Supabase by pasting one file into the SQL Editor.
- Tested on a fresh PostgreSQL 16 database with `anon`/`authenticated` roles:
  - 31 menu items and 38 role permissions created;
  - RLS on every table and no grants to `anon`/`authenticated`/`PUBLIC`;
  - a second run is refused;
  - `npm run migrate` afterwards reports "Database is up to date".
- Added `supabase/setup/create-app-login.sql`. It gives `a1_app` LOGIN with a random password and generates `APP_ENCRYPTION_KEY` and `CRON_SECRET` inside Postgres, so no secret is typed or committed. Tested: the generated password logs in as `a1_app`, and the key decodes to 32 bytes.
- Fixed the docs: `a1_app` is created NOLOGIN, so the set-up must use `alter role a1_app with login password …`.
- Storage requests now also send the key in the `apikey` header (needed for Supabase's newer secret keys; not yet tested against a real project).
- **Maintenance rule:** whenever a migration is added, run `node scripts/build-setup-sql.mjs` and commit the regenerated file.

### 2026-12-11: build no longer needs the database; health check

- The first deploy on the owner's new Vercel account (build region iad1) failed: prerendering `/`, `/menu`, `/notices` and other public pages took over 60 s each, because their database queries did not complete from the build machine. The cause on the database side is not yet known (the owner will check `/api/health` on the live site).
- Fix: `export const dynamic = "force-dynamic"` in `src/app/(site)/layout.tsx`, so public pages render on request. Data stays cached by `unstable_cache` with tags. Verified: `next build` with a database that never answers finishes in about 30 s.
- Added `GET /api/health` (public, `no-store`). It returns `{ok:true,database:"ok"}`, or a short error code plus hint (env field names only, never values or the error text; the full error is logged). E2E test added.
- Verified locally: lint, typecheck, 84 unit, 12 integration, 33 e2e tests pass, and check-sql finds no schema errors in 259 statements.
- Live check on a1-family.vercel.app: `/api/health` returned `{"ok":true,"database":"ok"}`, so the runtime reaches Supabase. Why the build machine's queries hung was not investigated further, since builds no longer query the database.
- `vercel.json` now sets `"regions": ["sin1"]` so server code runs in Singapore, next to the Supabase database (ap-southeast-1), instead of Vercel's default US East.

### 2026-12-11: admin pages hanging on the live site (fixed)

- Symptom: after sign-in, the dashboard (where sign-in, MFA and password change redirect) loaded forever. Then other admin pages hung too, while `/api/health` and signed-out pages worked. The database showed no stuck queries.
- Reproduced with a temporary staff test account (`claude-test@example.com`; the owner should disable it). Single-query pages answered in under 1 s. The dashboard, which runs many queries at once, hung or returned 500, and afterwards other pages hung as well.
- Cause: Supavisor (Supabase's pooler on port 6543), before 2.10, hangs on pipelined queries in transaction mode, as documented in postgres.js's README under "Connection poolers". postgres.js pipelines concurrent queries on one connection by default.
- Fix in `src/lib/db.ts`: `max_pipeline: 1`, plus `query_timeout: 30`, so a silent pooler produces an error instead of a hang. Regression test: `tests/integration/db-options.test.ts`.
- The earlier "idle connection recycling" change (c64e401) was based on a wrong guess and has been reverted.
- Local pgbouncer in transaction mode does NOT reproduce this; only the real Supavisor does.

### 2026-12-11: UI/UX refinement brief: admin lists, navigation, Journey and Featured in

- **Admin lists (phase 2):** every admin list (menu, menu categories, outlets, promotions, reviews, users, enquiries, receipts, sales, expenses, expense categories, suppliers, audit log, Our Journey, Featured in) now uses one toolkit:
  - `src/lib/list.ts`, `src/lib/lists/*`, and `src/components/admin/list/*`;
  - server-side paging (10 per page) with numbering that continues across pages, jump to page, and "Showing x–y of N";
  - live debounced search that keeps filters; sortable columns;
  - per-row edit and delete; bulk select (row, page, or all matching, capped at 500) with a confirmation dialog;
  - "Create new" panels that hide the list, show a toast on save and refresh it.
  - Financial records are voided with a reason, never deleted. The audit log is read-only. `window.confirm` was replaced by `ConfirmDialog`.
- **Navigation (phase 3):** the public header keeps a fixed height and collapses to logo + menu button once scrolled. The menu panel closes on outside click, Escape or navigation, and focus returns to the button. `Reveal` gained variants and hides content only once JavaScript runs. `Parallax` is transform-only, runs only while on screen, and is off under reduced motion. The real stall photo (`public/brand/stall-front.jpg`, supplied by the owner) is used on the home and Our Story pages.
- **Forms keep their values on errors:** React 19 resets a form submitted through its `action` prop even when the server rejects it, which wiped what the person typed. `useSubmitKeepingValues` in `ActionForm.tsx` submits inside a transition instead. It is used by ActionForm, SecretResultForm, SaleForm, RedeemForm and ContactForm, and those forms keep `action=` so they still work without JavaScript. File inputs are cleared after a successful save.
- **Our Journey and Featured in (phase 4):** migration `20261211000001_journey_press.sql` (photos on timeline entries; verified date, precision, logo and permission-gated thumbnail on media features).
  - Admin pages: `/admin/content/journey` and `/admin/content/press`.
  - Public components: `JourneyTimeline` (scroll-filled line, alternating photo/text) and `FeaturedIn` (editorial cards).
  - The Tidbits logo (`public/brand/press/tidbits-mag.png`) was supplied by the owner. AHAT has no logo on file, so its name is set in type.
- **SQL Editor updates:** `scripts/build-setup-sql.mjs` now also writes `supabase/setup/updates/<migration>.sql`, one paste-ready file per migration. Tested on a scratch database: applying out of order is refused, a re-run is refused, and `npm run migrate` afterwards reports "up to date".
- **Owner action needed:** paste `supabase/setup/updates/20261211000001_journey_press.sql` into the Supabase SQL Editor before deploying this code. The new pages query the new columns.

### 2026-12-11: UI/UX brief phases 5–8: outlets, Google reviews, Instagram, Google menu import, QA

- **Outlets (phase 5, migration `20261211000002_outlets_hours.sql`):**
  - Tampines St 43 and Ubi Ave 1 with the owner's addresses and hours (10am–12:30am, 11am–10pm), and the hours disclaimer setting.
  - Past-midnight hours, date exceptions (public holidays, closures), temporary closure, public notice and map embed link.
  - Map: one pin per outlet with a browser key, else the saved embed links; never the registered address.
- **Google reviews (migration `20261211000003_integrations.sql`):**
  - Places API (New), server-side, per outlet. Only 4★+ reviews are shown, labelled by outlet, with author attribution; there is no combined rating.
  - Review text is not stored. It is cached for 6 h, and failures are not cached.
  - Admin `/admin/reviews/google`: pending-configuration steps, refresh, last sync and errors, filters, hide/feature.
- **Instagram (same migration):**
  - Official Instagram API with Instagram Login. Tokens are pasted per account, checked, stored encrypted and renewed by `/api/cron/instagram` (daily 06:15 SGT).
  - Posts are deduplicated on media id; images are copied locally from Instagram's CDN only. Posts deleted on Instagram are marked removed and their images deleted.
  - Errors keep the existing posts. Like/comment counts are real only.
  - Admin `/admin/instagram`.
  - Home page: one large card plus four; honest fallback (profile links and the featured post C16Lj-AhIlm).
- **Google menu import (phase 7, migration `20261211000004_menu_import.sql`):**
  - A screenshot per outlet is read by Claude, producing a diff (new/changed/unchanged/missing).
  - An admin ticks lines and applies them in one transaction:
    - new dishes become drafts needing verification;
    - prices become outlet prices with `outlet_menu_price_history`;
    - missing dishes are only marked unavailable at that outlet.
  - Sales keep their own price snapshots.
  - Outlet prices can also be set by hand on a menu item (reason required). The public menu shows outlet differences.
  - The Google Business Profile API (owner OAuth + approved access) was not available, so screenshots are the method.
- **QA (phase 8):**

  | Check | Result |
  |---|---|
  | lint, typecheck | clean |
  | unit tests | 115 passed |
  | integration tests | 22 passed (new: Instagram sync, menu import) |
  | e2e | 33 passed |
  | check-sql | no schema errors |
  | `next build` | OK |
  | public pages at 320/375/768/1280 | no overflow, no console errors |
  | new admin pages at 320/375 | no overflow (Instagram admin fixed at 320) |

  - Updated the e2e admin page list for the "/new → ?create=1" redirects introduced in phase 2.
- **Not tested against the real services** (blocked from this environment or no credentials): Google Places, Instagram Graph and the Anthropic API were exercised with fakes only. The Google and Meta terms pages could not be read.
- **Owner actions before deploying this code:** paste these into the Supabase SQL Editor, in order:
  - `supabase/setup/updates/20261211000001_journey_press.sql`
  - `supabase/setup/updates/20261211000002_outlets_hours.sql`
  - `supabase/setup/updates/20261211000003_integrations.sql`
  - `supabase/setup/updates/20261211000004_menu_import.sql`

  Then push. Migration 0002 rewrites the Tampines St 43 row and adds Ubi Ave 1; if an Ubi outlet was already added by hand in production, merge or archive the duplicate.

## 2026-12-13: design refinements, four languages, company assets

Three briefs from the owner, delivered on one branch.

### 1. Design refinements

- **Hero:** a 12-second seamless loop made only from the owner's genuine stall photos (`docs/HERO_ANIMATION.md`). It shows the poster only under reduced motion or Data Saver, and has a pause button.
- **Navbar:** the hamburger fix.
- **Instagram:** previews, and on-site video playback from the official API's video link. The official embed is the fallback when the link expires (`instagram_posts.video_url`). Nothing is scraped.
- **Outlets map:** Leaflet with free OneMap tiles, so the Google Maps key is no longer needed. Pins show live status: open, closed, temporarily closed, "hours may differ".
  - Admins keep a public-holiday list (Admin → Outlets → Public holidays). On a listed date with no hours entered, the site says "Hours may differ".
- **Footer:** clean-up; the registered name wraps properly.
- **GrabFood:** a call to action shown only when `ordering.grabfood_url` is set in Settings.
- **Admin:** action icons have consistent enabled/disabled states. Permissions are still enforced on the server.

### 2. Multilingual website (English, 中文, Bahasa Melayu, தமிழ்)

- **URLs:**
  - English pages have no prefix (`/menu`); other languages use `/zh/...`, `/ms/...`, `/ta/...`.
  - `/en/...` redirects (308) to the unprefixed URL.
  - Each page has hreflang alternates and a localized canonical; the sitemap has 164 URLs.
- **Language selector:** in the header and footer, and it keeps menu filters.
  - The choice is remembered in one cookie, `a1_locale`, which is removed when switching back to English. It is listed in the Privacy Policy.
  - The cookie redirects document loads only, never prefetches. That fixed English pages showing Chinese after switching back.
- **Fixed website text** lives in `src/i18n/messages/{en,zh,ms,ta}.ts`. **The zh/ms/ta files are first drafts, NOT reviewed by native speakers.**
  - Missing keys fall back to English.
  - Promotion terms, the Privacy Policy and the Terms stay in English, with a note.
- **Admin-written content** (home page, story, notices, categories, dish descriptions and dietary notes, timeline, promotions) is translated in Admin → Content → Translations (`app.translations`).
  - Draft → publish. A published translation is shown only while the English it was made from is unchanged; otherwise the site falls back to English and the admin shows "English changed".
  - AI suggestions are drafts only. An unedited AI draft needs "Checked by a fluent speaker" before publishing. They use the same AI switch and rate limits as receipts.
  - Dish names are not translatable.
- **Fixes found along the way:**
  - four pages had no `<h1>`;
  - the header overflowed at 320–375 px;
  - Our Story scrolled sideways on mobile.

### 3. Company assets, menu photography, logo, SEO (`docs/ASSETS.md`)

- **Logo:** the supplied logo replaces the old one everywhere: header, mobile menu, footer, hero badge, 404, admin sign-in and sidebar, the OG image, structured data, icon.png, apple-icon.png and a new favicon.ico.
  - The old files are kept in `assets/source/previous-logo/`; the old URLs redirect (308).
- **Dish photos:** the 24 supplied dish photos had their printed label band cropped off and were saved as WebP under `public/brand/menu/` with descriptive names. Next.js serves AVIF/WebP at responsive sizes.
  - Seven whose printed name clearly matches a menu dish are attached by migration `20261214000002_menu_photos.sql`. It is data only, and skips dishes that already have a photo.
  - The other 17 wait in the new **Admin → Menu → Photo library**.
  - The menu boards say "photos for illustration purposes only", so every one is marked `is_real_photo = false`, and the site labels them "Illustrative photo" in all four languages.
- **Dish photo admin:**
  - instant preview and type/size checks in the browser;
  - server-side magic-byte checks;
  - replace (old file kept until the new one is saved);
  - edit alt text and the real/illustrative label;
  - attach from the library;
  - remove (keeps a cover; never deletes library files).
  - Every action requires `menu.manage` and is audited. Orphaned uploads are cleaned up when a database write fails.
- **Banners:** two menu-board banners, on the home page (after Customer favourites) and on the menu page (after the list).
  - They keep their printed text readable by scrolling sideways on small screens.
  - They have translated captions saying the photos are illustrative, and a "View full size" link. They are lazy-loaded.
- **Not used:** two reference photos (a menu board with prices, and a laminated menu with a crescent-and-star symbol). The board prices are listed in `docs/ASSETS.md` for the owner to verify; **no prices were entered.** The two boards also disagree with each other. No halal wording was added.
- **Source files:** the originals the site uses are kept, untouched, in `assets/source/` (not served).

### QA

| Check | Result |
|---|---|
| lint, typecheck | clean |
| unit tests | 150 passed (new: i18n dictionaries, photo library/logo assets) |
| integration tests | 22 passed |
| e2e (production build) | 33 passed |
| check-sql | 420 statements, no schema errors |
| `next build` | OK |
| i18n sweep: 4 languages × 11 pages × 320/375/1280 | all 200, correct `lang`, no raw keys, no console errors, no page overflow |
| Language switcher (browser) | keeps filters, remembers the choice, back to English clears the cookie |
| Translation admin (browser) | draft not public, publish shows on `/zh`, English edit falls back to English, revert restores, unpublish keeps the draft, unchecked AI draft refused, audit entries written |
| Photo admin (browser) | attach (and duplicate refused), wrong type and too large refused in the browser, bad bytes refused by the server with the form kept, upload, cover, edit details, replace (old file deleted only after), remove (library file kept), public pages updated, audit entries written |
| Authorisation (browser) | staff session submitting an admin photo form: refused server-side, nothing written |
| New logo, banners, dish photos | checked visually at 375 and 1280; icons, OG image and redirects checked with HTTP requests |

**Not tested:** AI translation suggestions against the real Anthropic API (no key in this environment; the "not set up" state was checked).

**Owner actions** (Supabase SQL Editor):

1. **Before merging:** paste `supabase/setup/updates/20261213000001_refinements.sql`.
2. Merge (Vercel deploys).
3. **After the deploy is live:** paste `supabase/setup/updates/20261214000002_menu_photos.sql`. Photos appear within 5 minutes.

Then:

- have fluent speakers review the zh/ms/ta drafts;
- confirm the dish names and enter verified prices;
- send sharper originals of the dish photos if they exist.

**Known limitations:**

- `/menu/<unknown>` returns HTTP 200 with the not-found page and `noindex`, because of the `loading.tsx` streaming boundary. This happened before this work.
- The supplied dish photos are 312 px wide and look soft on large screens.
- The GrabFood listing URL must be set by the owner.

## 2026-12-14: Complete dish catalogue, click tracking, popularity rankings

Brief: put every dish from the owner's photo ZIP (`A1_family_dish_items.zip`, 24 JPEGs) on the website, record real customer clicks on dishes, show the six most-clicked dishes on the home page, rank side dishes separately, and show click statistics in Admin → Menu.

### Catalogue

- The ZIP holds **24 images, all dishes** (the same 24 as `docs/ASSETS.md`): none unidentifiable, none duplicated. Each carries its English and Chinese name in a printed label.
- 7 matched existing dishes (attached by `20261214000002_menu_photos.sql`). **17 are new dishes** added by `20261214000003_dish_catalogue.sql` with their photo as the cover (illustrative). Result: 48 published dishes, 24 with a photo (every supplied photo is used once).
- **Nothing invented:** no prices, no descriptions. Names are the printed labels, spelt out. All 17 are `needs_verification` with a review note saying what to check (e.g. the aglio olio dishes and carbonara aren't on the menu-board banner; "Chicken Chop Rice" vs the existing "Chicken Chop"; the burger set doesn't say which burger). Aglio olio and carbonara got their own category, "Aglio Olio & Carbonara".
- Renamed before release (not applied anywhere but local dev): `…13000002_menu_photos` → `20261214000002_menu_photos`, so the schema update can run before the deploy.
- `PHOTO_LIBRARY.suggestedSlug` is now set for all 24; unit tests check photo ↔ dish ↔ migration agreement.

### Click tracking and rankings

- **What counts:** a visitor who accepted analytics opening a dish's page. One row in `menu_item_opens` per qualifying open; see `docs/DATABASE_SCHEMA.md` and `SECURITY.md` for the rules and safeguards (30-minute same-visit de-dupe, event id uniqueness, bot/prefetch/cross-site/staff exclusion, rate limits, hashed visit id, append-only table, history kept if a dish is deleted).
- **Rankings** (`src/lib/popularity.ts`, one definition for home, menu and admin): score = opens; ties → more distinct visits → most recent open → name; public window = last 30 days in Singapore time; a dish needs ≥ 3 opens from ≥ 2 visits, published, available, active category. Main dishes and side dishes are ranked separately (`menu_categories.course`).
- **Home page** "Our Most Popular Dishes": top six main dishes automatically; empty places go to Staff picks (labelled); if there are neither, the first dishes on the menu. Cached 10 min.
- **Menu page:** categories with `rank_by_popularity` (Side Dishes) list ranked dishes first with "No. n most viewed" on the top three; every dish stays listed.
- **Admin → Menu:** popularity panel, period filter (today/7/30/90 days/all/custom, Singapore dates), main/side, category and search filters, Opens sort, opens/visits/▲▼ change/rank/last opened per dish, top-10 main and side charts, a trend line, and a per-dish panel. Category form has "Kind of food" and "list most-viewed first". Existing create/edit/archive/photo/availability actions are unchanged.
- Maintenance cron clears `visitor_hash` after 25 months; Privacy Policy updated.
- "Featured" is now labelled "Staff pick" (the existing `is_featured` flag).

### QA

| Check | Result |
|---|---|
| lint, typecheck | clean |
| unit tests | 161 passed (new: ranking rules, ties, periods, bot filter; catalogue migration) |
| integration tests | 30 passed (new: recording, dedupe incl. concurrent, ineligible dishes, append-only grants, history kept on dish delete) |
| e2e | 33 passed |
| check-sql | 427 statements, no errors |
| Browser, real visitors (4 simulated visits) | opens recorded once per visit despite reloads and 5 repeat opens; browsing menu/home records nothing; declined consent, automated browser and signed-in admin record nothing; forged, curl, cross-site, prefetch and count-inflation posts record nothing |
| Browser, public | home shows ranked cards (No. 1-4) + Staff picks, sides order Cheese Fries, French Fries, Chicken Nuggets then the rest, 48 dishes listed; en/zh/ms/ta × 320/375/768/1280 sweep all 200 with no overflow |
| Browser, admin | sort/filter/period/search/category/custom range, empty state, per-dish panel, category form; no page errors |

### Owner actions (Supabase SQL Editor, in order)

1. `20261213000001_refinements.sql`, then `20261214000001_dish_popularity.sql`: **before** the deploy.
2. Merge to `main` (Vercel deploys).
3. After the deploy is live: `20261214000002_menu_photos.sql`, then `20261214000003_dish_catalogue.sql`.

### Limitations

- The ranking is only as good as the data: until real visitors accept analytics and open dishes, the home page shows Staff picks. No counts are seeded.
- Visitors who decline analytics aren't counted, so counts understate real interest.
- Tracking is deliberately not unbeatable (see SECURITY.md); it is a popularity signal, not sales.
- Prices are still missing for all dishes, including the 17 new ones. The new dishes need the owner's confirmation before relying on them.

## 2026-12-15: UI/UX refinement, motion, branding, admin sidebar and forms

Code only. No database migration and no new environment variable. Production was not touched.

### Findings worth knowing (so nobody goes looking for what was never there)

- **White navbar:** no earlier version of the site ever had a white navbar at the top (checked in git history). It was built to the brief, not restored.
- **Our Journey:** the scroll-driven timeline code is unchanged since commit `04e1c46` (only translated labels differ). There was no different earlier version to restore. What changed is contrast: year numbers and date labels use the darker gold `#946000` (5.3:1 on white).
- **Mascot:** no image-generation tool was available, so no new smiling illustration was drawn. The existing round badge version of the logo is used (hero uses the full logo image, contact page uses the badge with a speech bubble). A custom smiling mascot needs a designer or an image tool.

### Customer site

- **Navbar** (`SiteHeader.tsx`): white with dark text at the top, dark with light text once scrolled past 64px (back to white under 24px, so it never flickers). Heights, logo size, name and selector are identical in both states; only colours change (300 ms). The full name "A1 Family Ayam Goreng & Western Food" is never truncated: two lines on phones, one line from 640px; inline links appear from 1280px, the hamburger below that.
- **Hero:** mascot-based hero restored on a plain brand backdrop (no stall photo). `HeroReel` (video) was removed from the page; its files in `public/brand/hero/` are kept but unused. The backdrop container is marked `data-hero-backdrop` for a future parallax image.
- **Menu board:** one artwork (`/brand/banners/a1-family-signature-dishes.webp`) on home and menu pages, with a scroll reveal, a sideways-scrolling strip on small screens, and a click-to-enlarge dialog (Esc, Close button or backdrop closes it). "View full size" is kept.
- **Chef's Pick:** the featured badge was renamed from "Staff pick" in all four languages and in the admin. The flag is still `is_featured`; popularity rank badges ("No. n") stay separate.
- **Motion:** `Reveal` on section headings, dish cards and footer; `Float` for gentle loops; a progress line and section dots on the home page (large screens); a desktop-only cursor ring. All of it stops under `prefers-reduced-motion`; the ring never shows on touch devices; nothing intercepts scrolling.
- **Home sections** have ids and a minimum height of about one screen on large displays only (`.screen-section`), never a fixed 100vh.
- zh/ms/ta wording for the new strings is an unreviewed draft: have fluent speakers check it.

### Admin

- **Sidebar** (`AdminShell.tsx`, `nav.ts`, `AdminIcons.tsx`): grouped into Overview, Money, Menu & food, Business, Website and System using only real pages. Collapsed icon rail by default; opens on hover, keyboard focus or pin (cookie `a1_admin_nav`, value `pinned`). Below 1024px it is a drawer. The nested scrollbar is gone. Permission filtering is unchanged and still server-checked; hiding links is not authorisation.
- **Forms and filters:** shared `input` class no longer overflows its container; search boxes, filter selects and the pagination jump box were resized; filter selects are full width on phones; Outlet opening hours, Sale item rows, Expenses and Security layouts no longer overflow at 375px; long Settings values use a text area.

### Owner actions

1. Run SQL files 3 and 4 from the previous release if not already done: `20261214000002_menu_photos.sql`, then `20261214000003_dish_catalogue.sql`.
2. Have the zh/ms/ta wording reviewed.
3. Deploy only when ready: merging to `main` triggers Vercel. This branch has not been merged.


## 2026-12-14: Motion design, smooth scrolling and the Our Journey timeline

Code only. No database migration, no new environment variable, **no new dependency**. Production was not touched: this is branch `claude/motion-design-system`, not merged. How it works and the rules for adding to it: `docs/MOTION.md`.

### What changed (customer site; the admin only got small transitions)

- **Scrolling:** native CSS smooth scrolling for jumps only (anchors, the timeline's years, the section dots), with room under the sticky header (`scroll-padding-top`). No scroll library, no scroll-snap, no scroll locking: wheel, trackpad and touch stay native. Reduced motion turns smooth scrolling off.
- **Motion system:** one set of tokens (durations, curves, distances, stagger) in `globals.css` with TypeScript copies in `src/lib/motion.ts` (a unit test fails if they drift apart); reusable `Reveal` variants, `Parallax`, `Mascot`, `LoopScope` and one shared scroll engine (one passive listener, nothing runs while the page is still).
- **Our Journey** (home and Our Story): the progress line fills with the scroll, the active year is computed from the real scroll position every frame (so it is right backwards, on resize, after images load and when opening `#journey-2012`), years are real links (keyboard, no-JS), stable on phones, tablets and landscape phones. No photos exist for the milestones, so the stage is typographic; no stall or menu board photo is attached to a year.
- **Hero, menu board, dish cards, reviews, outlets, contact, navigation:** choreographed hero entrance (the headline is never hidden), mascot float/breathe/blink/hello, selective parallax (off on touch and under 768 px), image wipes, card lift and zoom, animated nav underline, drawer stagger, hamburger that glides into a cross, outlet pins that drop in, review stars that fill, form-field and success feedback, desktop cursor accent.
- **Mascot:** the owner's existing artwork is animated; no new poses were drawn (no image-generation tool was available). Four flat decorative SVG ornaments only (never presented as photos).

### Bugs found by testing and fixed

- **Opening `/#journey`-style addresses often stayed at the top.** Pages stream in behind `loading.tsx` and the browser's one jump happens while the section is still hidden. Pre-existing: on the live `main` the landing worked in only 8 to 11 of 16 attempts on desktop and 2 to 4 of 16 on a throttled phone (across test runs). New `HashScroll` makes it 16 of 16 on both.
- **The first screen vanished and faded back in** (pre-existing in kind, worse with more reveals). A page-wide "hide everything" switch hid first-screen blocks that were not hydrated yet: on the Contact page they were visible at 0 ms, hidden from 40 ms and back from 520 ms. Measured as "still fading 160 ms after it appears" in 10 loads: the first version of this branch 10 of 10 on desktop (Contact and Menu) and 4 and 8 of 10 on a throttled phone; `main` itself 1 and 5 of 10 on desktop and 7 and 8 of 10 on the phone. Reveals are now armed per element and only for content still below the screen: 0 of 10 in all six cases (Contact, Our Story and Menu; desktop and throttled phone).
- **Some hover and press transitions snapped instead of easing.** In Tailwind v4 `translate-*`, `scale-*` and `rotate-*` set the separate `translate`, `scale` and `rotate` properties, so a `transition-[...transform...]` list does not ease them. Fixed in 9 places; documented in `docs/MOTION.md`.
- **A clicked year (or an opened `#journey-…` address) could highlight the NEXT year on tall phones and tablets.** The year is current once its marker passes a reading line 40 % of the way down the space under the sticky bars, and on a tall screen the next marker could already be above that line when the clicked milestone landed. Found by a probe over 14 screen sizes (66 of 168 landings wrong on each of Our Story and Home, at 412 to 1024 px wide); it only affected this branch's own new timeline and never reached `main`. Fixed in two parts: a CSS minimum height on each milestone worked out from the reading-line fraction (plain CSS, so it also covers an address opened directly before any script runs) and `landingScroll()` for clicks. Afterwards 0 of 336 wrong, 0 of 72 on a slow phone, 0 of 120 in Chinese and Tamil. Unit tests parse the two CSS rules and fail if the floor stops covering the reading-line distance, plus a 400-case property test; six e2e tests click and open every year on three tall screens. **Visible side effect:** on phones from about 390 × 844 upwards and on upright tablets each milestone is now at least ~40 % of the screen tall, so there is more white space under short milestones (at 412 × 915: 305 px per milestone instead of 205 to 263 px, the page 186 px longer; at 768 × 1024: 349 px instead of 224 to 260 px, 337 px longer). Phones of 375 × 667 and smaller and laptop screens are unchanged.
- **A block that a layout change pushed into the bottom 8 % of the first screen stayed hidden until the reader scrolled.** The scroll observer ignores that strip on purpose; the first screen is normally armed per element, but a picture, a font, an embed or the page replacing its loading spinner can move a block into the strip after it was armed. Seen on Reviews at 1440 × 900 (the footer started 21 px above the bottom edge; 1 of 84 loads). A second, zero-margin observer now shows such a block until the reader first scrolls (0 of 84 afterwards). A new e2e test moves a block into the strip on purpose; it fails on the version without the fix and passes with it.
- **An infinite pulse ran off screen** on the Instagram embed placeholder whenever Instagram could not report a height. It now pulses five times and rests.

### Verification (run in the build container: Chromium only, PostgreSQL 16 locally, production build)

| Check | Result |
|---|---|
| `eslint src tests` and `tsc --noEmit` | clean |
| Unit tests (Vitest) | 17 files, 195 tests passed (30 for the motion tokens and the Journey maths) |
| `node scripts/check-sql.mjs` | 427 statements, no schema errors |
| Integration tests (local PostgreSQL 16) | 5 files, 30 tests passed |
| End-to-end tests (Playwright, Chromium) | 81 passed in 1.9 min (48 are the new motion tests) |
| `next build` | passed, no warnings, 51 static pages |
| Navbar against `main` (4 languages × 6 widths, top and scrolled) | 24 of 24 identical: 64 px high at 320 and 375 px, 72 px from 768 px; same logo width, colours and no clipping |
| 10 phone and tablet profiles × 6 pages | no sideways scrolling; no cursor accent or parallax on touch; the clicked year landed clear of the bars and was current on all 10 |
| Journey landing: 14 screen sizes, both pages, every year clicked forwards and backwards and every `#journey-…` opened | 0 of 336 wrong (66 of 168 wrong per page before the fix); slow phone 0 of 72; Chinese and Tamil 0 of 120 |
| First screen still fading 160 ms after it appears (10 loads each) | 0 of 10 in all six cases (an earlier version of this branch: up to 10 of 10; `main`: 1 to 8 of 10) |
| Block left hidden in the bottom strip of the first screen (84 loads) | 0 (1 before the last fix) |
| Opening `/#journey` | 16 of 16 on desktop and on a slow phone (`main`: 8 of 16 and 3 of 16 in the final run) |
| Speed against `main` | JavaScript +5 to +9 KB per page (+2 to +3 KB gzipped); 0 animation frames while a page sits still; first paint within about 12 ms of `main` on the other pages, but **the desktop home page is about 20 ms slower** (16 alternating loads: heading visible at 122 ms against 101 ms, first paint 180 against 164; its HTML is 10 KB larger); slow frames while scrolling the same as `main` (Menu on a slow phone 0 and 0; desktop home 1 to 4 per run on both); layout shift the same as `main` apart from the Instagram embed's own timing |
| Contrast of the timeline text | at least 5.05 : 1 in every state |

Not run: Safari, Firefox and real phones. Chromium only, with device emulation. How each number was measured: `docs/MOTION.md`, "Measured results".

### Findings that are not caused by this work (so nobody goes looking for them)

- With JavaScript switched off a visitor sees only the loading spinner (pages stream in behind `[lang]/loading.tsx` and a script reveals them). Same on `main`.
- Instagram's own embed grows from 640 to about 683 px after it loads, which can push the footer once (layout shift 0.05). Same on `main`.
- On the home page Chromium logs "Permissions policy violation: unload is not allowed in this document" (9 of 10 device profiles). It is written by Instagram's own embed scripts (`static.cdninstagram.com`); nothing in this code uses `unload`, and `main` logs it too.
- On a very short page (Reviews with few reviews) the footer moves into view when the spinner is replaced (shift about 0.075 at first paint). Same on `main`.

### Not done, on purpose

No Lenis or other scroll library (it fights the Leaflet map and dialogs and breaks "never hijack scrolling"); no scroll-snap; no split-text effects; no counters (the only genuine numbers are years, which must never count up); no animated dividers, page-transition wrapper or sliding tab pill; no new mascot poses.

### Owner actions

1. Have fluent speakers check the new Chinese, Malay and Tamil wording for the timeline navigation label (`story.timelineNav`); it is an unreviewed draft.
2. Check on a real iPhone and Android phone (and in Safari and Firefox) before relying on this: only Chromium was available, with device emulation.
3. Deploy only when ready: merging to `main` triggers Vercel. No SQL is needed for this work.




## 2026-12-15: Website refinement: Our Journey to the reference look, one-line brand name, mascot pictures, hero kitchen, cursor, touch targets

Code, pictures and docs only. No database migration, no new environment variable, **no new dependency**. Production was not touched: this is still branch `claude/motion-design-system`, not merged. It continues the motion work above, so the two would go live together. Details and the rules for adding to it: `docs/MOTION.md` (Journey, Hero, cursor, measured results) and `docs/ASSETS.md` ("Mascot poses").

### What changed (customer site only)

- **Our Journey** (`9ae2228`), home page and Our Story: rebuilt to the two reference pictures the owner supplied (the dark home band and the cream Our Story page). From 768 px the milestones alternate, a big gold year on one side of a gold line with a dot per milestone and the text on the other; on phones the year sits above its text beside a line on the left. The patterned "stage", the pill, the rail and the year-jump buttons of the first version are gone (the references have none). It still shows whichever milestones an admin has published (2000, 2012, 2019 and Today now); no history is written in code, and the disclaimer under it is unchanged.
- **How the scroll effect works:** the timeline is scrubbed by the real scroll position, not triggered by it. On every scroll frame the shared scroll engine measures where each marker is on the screen and writes three numbers on each milestone: how far it has arrived (`--p`), a small drift of its year (`--d`, off on touch) and how much of the line below it is filled (`--f`, the tip of the fill is exactly the tip of the line). CSS turns those into the effect. So it plays backwards when you scroll up, and it is right after a fast scroll, a resize, or opening `/our-story#journey-2019`. Nothing is pinned, scrolling is never taken over, and without JavaScript or with reduced motion every milestone is simply shown in place.
- **Brand name** (`12ef29e`): "A1 Family Ayam Goreng & Western Food" is one line in one font, weight, size and colour at every width from 320 px, aligned with the navigation (its size is the room the bar leaves it: `.brand-box`). On portrait phones under 480 px the header's language button moved into the top of the menu panel to make that room. At 320 px the name is small (about 9.7 px).
- **Mascot pictures** (`3f1f2b5`): the mascot has a white oval on its tummy with a green "A1", and every mascot picture the site uses now shows it. The existing badge, logo and icons already did (audited, not changed). The new hero pose (the waving pose with the tray of burger and fries, from the sticker sheet the owner supplied) had no circle, so the oval and letters were added from the official logo, and its background was removed properly: cut from the outside in, edge rebuilt so there is no white or grey halo on any background, real alpha channel. Originals are kept in `assets/source/mascot/`; rebuild with `node scripts/build-mascot.mjs`.
- **Hero** (`3c179f8`): the simple mascot (no glitter, glow or sparkles) beside two original hand-drawn vector cartoons: a burger that builds itself layer by layer as the page loads, then bounces now and then, and a pan on a flame with steam and a piece of chicken tossed up and caught. Plain CSS, transform and opacity only, inline SVG (nothing to download), a fixed shape so nothing moves while it loads, loops that run only while the hero is on screen, and the finished picture standing still for visitors who prefer reduced motion. On phones the picture comes first, then the text.
- **Custom cursor** (the last commits of this round): restyled to a golden ring with a yolk-yellow dot, each with a thin dark edge so both can be seen on cream and on charcoal (checked in screenshots of the real site: on the dark hero, on a cream section, over a link and over a dish card). The ring grows over links and buttons, more over dish cards, and shrinks over text fields. Mouse only; the real cursor is never hidden; the two shapes ignore pointer events, so selection, forms and keyboard use are untouched; gone on touch screens and with reduced motion.
- **Smooth scrolling:** nothing new was needed; the native CSS smooth scrolling from the first motion pass (jumps only, room under the sticky header, no library) is still there and covered by the existing tests.
- **Touch targets** (the last commits of this round): on touch screens only (`pointer-coarse:`), everything a finger has to hit is at least 44 px each way. Mouse users see no change. Shared button size `sm`, outlet buttons, menu category buttons, the promotions' question rows, the consent checkbox, the home link, header and menu-panel links, the footer link lists and language links, the stand-alone links ("Full menu", "See the full menu", "View full size", the timeline's source links, Instagram and Facebook on Contact), the Instagram follow buttons, the menu board's close button, the side dots and the map's zoom buttons. Links that are words inside a sentence are left at text size.

### Bugs found by testing and fixed

- **The hero's loops kept running off screen** (10 of 11 still running after scrolling away). A loop sets `animation` as a shorthand, which resets the play state to "running", so the single-class pause rule lost to any loop later in the stylesheet. The rule is now written `.motion-loop.motion-loop`; a unit test and a browser test guard it. Found by the new hero tests.
- **The hero's buttons could end up under the first-visit consent banner.** A taller picture centred the text column 22 px lower at 1280 × 720. Wide screens now align the text to the top (`lg:items-start`); the buttons sit at the same height at every width from 1280 px.
- **Touch targets under 44 px** across the site (listed in `docs/MOTION.md`, "Screens, touch and accessibility"), first by a sweep of 15 device profiles and then, after `tests/e2e/responsive.spec.ts` was written, by that test: the footer's link lists were 18 px tall, "中文" and "தமிழ்" were 28 and 31 px wide, and the map's zoom buttons were 30 px. The contact form's consent checkbox was squashed to 13 px wide by its flex row (`shrink-0`).
- Not a bug but worth knowing: a first "broken pictures" count of 38 in the sweep was a false alarm. They were lazy pictures inside the closed full-size dialog that the browser had (correctly) not downloaded; the test now counts only pictures that finished loading with no pixels.

### Verification (run in the build container: Chromium only, PostgreSQL 16 locally, production build)

| Check | Result |
|---|---|
| `eslint .` and `tsc --noEmit` | clean |
| Unit tests (Vitest) | 21 files, 232 tests passed (new: hero 12, cursor 9, mascot pictures 17; Journey and brand-name tests rewritten or added) |
| `node scripts/check-sql.mjs` | 427 statements, no schema errors |
| Integration tests (local PostgreSQL 16) | 5 files, 30 tests passed |
| End-to-end tests (Playwright, Chromium) | 194 passed in 3.8 min: the existing admin, public and security tests, the motion tests (51), the one-line brand name (34), the hero (23) and the new screens test (53) |
| `next build` | passed, no warnings, 51 static pages |
| Device sweep: 15 emulated devices × 12 pages = 180 loads | 0 sideways scrolling, 0 errors or failed requests from this site, 0 broken pictures |
| `tests/e2e/responsive.spec.ts`: 320, 390, 412 phones, tablet upright and sideways, 1366 laptop, 1920 desktop | 53 of 53; every touch control at least 44 × 44 px |
| Keyboard, home page | first stop is "Skip to content"; 30 of 30 stops show a visible focus ring |
| Download size of the home page before scrolling (live site `1cac250` against this branch, same build and server setup) | desktop 465 → 486 KB (+21 KB: HTML +4 KB gzipped, JavaScript +2 KB, one more CSS file +4 KB, pictures 79 → 90 KB, the new mascot picture being 20 KB of those 90); slow phone 440 → 459 KB; fonts identical. JavaScript on six pages: +5 to +7 KB (+2 to +3 KB gzipped) |
| First paint, median (the upper middle load when the count is even) of alternating loads (main → branch) | desktop (8 loads): Home 152 → 128 ms, Menu 132 → 136, Contact 96 → 96, Our Story 112 → 112; slow phone (6 loads): Home 224 → 224, Menu 224 → 216, Contact 196 → 216, Our Story 236 → 224: no meaningful difference |
| Animation frames while a page sits still for 2 s | 0 on all six pages, desktop and slow phone, both builds |
| Opening `/#journey` (16 loads each) | 16 of 16 on desktop and on a slow phone (`main`: 10 of 16 and 2 of 16) |
| Slow frames (over 50 ms) in one scripted scroll down the home page | desktop 0 of 228 (`main` 3 of 218); slow phone 4 of 272 (`main` 1 of 272); the other pages 0 |
| Layout shift at load | 0 on every page on a slow phone; desktop 0 except Contact 0.0005 (`main` the same). Reviews showed 0.075 on `main` in the final run and on this branch in an earlier run: it is the short-page footer shift that exists on `main`, not new |
| Layout shift after scrolling the home page on a slow phone | this run 0.154 on the branch against 0.051 on `main`; all of it is Instagram's own embed growing and pushing the footer (three pushes of 0.051 against one). It flipped the other way in an earlier run, so it varies by run and is not from this code |
| **The one cost found: the home page's content shows late more often** | the page content appears after about 400 ms instead of about 130 ms in 22 of 40 desktop loads (55 percent) against 13 of 40 (33 percent) on `main` (suggestive rather than conclusive: a gap this large would arise by luck about 7 times in 100); Contact 12 of 40 against 9 of 40, Menu 14 of 40 against 16 of 40 (no real difference). The browser's largest-contentful-paint figure for the home page shows the same two humps on this branch (main heading: 4 of 8 desktop loads at 120 to 180 ms, 4 of 8 at 436 to 456 ms; slow phone 2 of 6 at about 310 to 320 ms, 4 of 6 at 624 to 700 ms), but on `main` it names a different, smaller element (a paragraph: desktop 140 to 272 ms, slow phone 424 to 648 ms), so those numbers are not like-for-like and the late rate is the measure to use. Cause: React's own 295 ms reveal timer winning a race that the bigger home page (+25 KB of HTML: the hero food and the rebuilt timeline) loses a little more often. **Not fixed**; real networks were not measured (`docs/MOTION.md`, "Speed, final build against main") |

Not run: Safari, Firefox and real phones. Chromium only, with device emulation. How each number was measured: `docs/MOTION.md`, "Measured results".

### Findings that are not caused by this work (so nobody goes looking for them)

- Instagram's own embed: its pictures come from `scontent-*.cdninstagram.com`, which the build container's network blocks (403), so the sweep logs those failures from a third party; they are not counted as this site's. The embed also grows after it loads, which can push the footer once, and it writes the "unload is not allowed" console message. Same on `main`.
- On the first visit the analytics-consent banner (fixed to the bottom of the screen) covers the bottom of the first screen. Same on `main`.
- The map's OneMap and Singapore Land Authority credit links stay small on touch screens. They are the map provider's required attribution and are left as they are.
- React's streaming reveal (the script that swaps the loading spinner for the page) waits about 295 ms whenever the browser has already painted the spinner, so on `main` a third of desktop home loads already show content late. This work makes it happen in more home page loads (last row of the verification table above); it did not create it.

### Not done, on purpose

- **No GIF, video or photograph of cooking in the hero.** The brief mentioned cooking GIFs and burger pictures, but none arrived (the files were the two Journey references and the mascot pictures). The food in the hero is original vector art, not presented as a photograph of any real dish. Send real clips or photos if they exist.
- No AI-generated food photographs; no new mascot poses were drawn (the pose is cut out of the owner's own sticker sheet); no scroll library, no scroll-snap; no year-jump navigation on the timeline.
- **The home page's late reveal was not fixed.** It would need a smaller home page (less markup and less streamed data) or dropping the loading spinner, which would change how every page opens. The cost is measured and written above so it can be decided on.

### Owner actions

1. Look at the branch on a real iPhone and Android phone, and in Safari and Firefox, before relying on it: only Chromium with device emulation was available.
2. Have fluent speakers check the rewritten Chinese, Malay and Tamil description of the hero mascot (`home.hero.mascotAlt`); it is an unreviewed draft. (The timeline navigation label named in the previous entry no longer exists: it went with the year-jump links.)
3. The flat green plate behind the hero mascot is a design choice (it makes the yellow mascot stand out from the dark band). Say so if you would rather have the mascot on the plain band; it is one rule and one element.
4. Decide whether the measured home page cost (content shown late in about 55 percent of fast desktop loads, against 33 percent before) is acceptable, or ask for a lighter home page. It was measured on a fast local connection only.
5. Deploy only when ready: merging to `main` triggers Vercel. No SQL is needed for this work.

## 2026-12-15: Logo to the top, menu tabs to their heading, a calmer reduced-motion Journey, and a guard for "same animations on every screen"

Branch `claude/nav-menu-animation-parity`, three commits beyond `e2fd99b` (the work itself; a follow-up with the press-while-a-page-is-loading guard and test fixes; this final update of the numbers and notes). Customer site only: no SQL, no dependency, no setting and no environment variable changed. **Status of the earlier entries:** the two entries above this one still say "not merged"; that work was released to `main` (fast-forward to `e2fd99b`) on 2026-12-15 on the owner's instruction and is live. This entry's work is **not** merged: `main` only moves on a fresh go-ahead.

### What the owner reported, and what was found

- **"Desktop animations are worse than mobile" (Our Journey, mascot, hero, no smooth scrolling, no cursor).** Audited with the production build in Chromium: with default settings a phone (390 × 844), two tablets (768 × 1024, 1024 × 768 touch), a 1366 × 768 laptop and a 1920 × 1080 desktop all run the **same** hero animations (`kb-bounce`, `kp-steam` ×3, `kp-flicker` ×4, `kp-jolt`, `kp-toss`, `float-y`), the same mascot float and one-off hello, the same smooth scrolling, and the same scrubbed Journey (milestones fading in part way, line filling part way, 1 to 2 milestones mid-arrival at a time). The desktop gets *more* (parallax, the cursor ring on a mouse, hover reactions). No code path switches an animation off for wide screens. With `prefers-reduced-motion: reduce` (Windows "Animation effects" off, macOS "Reduce motion" on, or the browser's rendering emulation) a desktop and a phone alike showed 0 running animations, no Journey values, no cursor ring and no smooth scrolling: exactly the owner's four complaints. **The most likely cause is therefore the owner's computer asking websites for reduced motion, which the site obeys. This could not be confirmed from here.** The report to the owner says how to check it and asks for a short screen recording if the setting is off.
- **Logo click.** On the home page the logo was a link to the page it was already on, which Next.js does not scroll (measured: scrolled to 3000 px, click, still at 2608 px, the end of the page). From other pages it already landed at 0 in every one of 55 measured clicks.
- **Menu tabs.** A tab filtered the list but did not scroll, so after choosing a category the reader could be left anywhere, and the bold heading could sit behind the two sticky bars.

### What changed

- **`src/lib/page-scroll.ts` (new):** `scrollTargetBelow` (pure) and `scrollPageTo` (smooth, or instant under reduced motion).
- **`SiteHeader.tsx`:** the logo glides to the top on the language's home page (also from `#journey`, dropping the hash with `replaceState`, no history entry, no reload), closes an open menu panel, leaves modified clicks to the browser; elsewhere it is the ordinary link to `href("/")`. **If a move to another page was just asked for and has not arrived** (the page you are on stays up until the next one is ready), pressing the logo goes home after all: the link is let through and takes over from that move, as any link to the home page does, while the page glides up. The first version swallowed that press and the Menu page then opened a moment later; this was found while chasing a flaky test and measured with the Menu page held back (0 of 3 ended on home before the guard, 3 of 3 after; 2 of 2 on `/zh`). Hover (mouse) tilts and swells the badge and grows an underline under the name; press dips the logo; resting look unchanged.
- **`MenuBrowser.tsx`:** pressing a tab (again too) slides the page so that category's heading sits 12 px under the sticky header plus the sticky search-and-tabs bar (measured live, not a fixed number); "All" goes to the first heading; the pressed tab is centred in its own sideways row; a `?cat=` address shows its tab in view without moving the page; typing in search never scrolls.
- **Reduced motion, Our Journey (`JourneyTimeline.tsx`, `globals.css`):** it keeps following the scroll (fades and the filling line and markers) but nothing slides, zooms or drifts: `--p` and `--f` are still written, `--d` is not, and `translate: none; scale: none` apply to the years, text parts, marker fill and photos. Hero and mascot loops, the cursor ring and smooth scrolling stay off. The old rule forced the finished picture (everything shown, line full).
- **Tests added or changed:** `tests/unit/page-scroll.test.ts` (new, 5); `tests/unit/motion.test.ts` (the reduced-motion stylesheet rule rewritten to the new contract, plus one test that the script no longer stops under reduced motion); `tests/e2e/logo-home.spec.ts` (new, 29: four device classes, hash, other languages, menu panel, keyboard, control-click, hover and press feedback, reduced motion, and four for a press while another page is still opening: English and Chinese on a laptop, a phone using the menu panel, and one that checks a stale note never stops the glide; in those tests the Menu page's answer is held back until the test lets it through, so "still on its way" is certain and not a matter of timing); `tests/e2e/hero.spec.ts` (the existing burger-comes-back test now waits for the Menu page to open before pressing the logo, see Findings); `tests/e2e/menu-tabs.spec.ts` (new, 21: every tab at five screen sizes, four tabs at five more, a repeated press, the pill row, a shared `?cat=` link, search, and the glide against the instant jump); `tests/e2e/parity.spec.ts` (new, 2: same hero loops, mascot, smooth scrolling and Journey on four device classes, and the same calm version under reduced motion); `tests/e2e/motion.spec.ts` ("Reduced motion" rewritten: instant scrolling and nothing waiting to be revealed; the Journey scrubbed with no movement at any position; the timeline's `openTimeline` helper now waits for the scroll reading under reduced motion too, and `putAt` waits until the picture stops changing, see Findings).

### Verification (run in the build container: Chromium only, PostgreSQL 16 locally, production build)

- Menu tabs, measured live on the local menu (All, Fried Chicken, Western Grill & Chops, Western Food with Rice / Spaghetti, Aglio Olio & Carbonara, Burgers, Side Dishes): on a 390 × 844 phone, an 844 × 390 landscape phone, a 768 × 1024 tablet, a 1366 × 768 laptop and a 1920 × 1080 desktop, every tab ends with its heading exactly 12 px below the bottom of the sticky bars (header 64 or 72 px, bars ending at 203 or 211 px), from the top of the page and from its very end; only that category is listed; the tab shows as selected and is in view in its row. The same check with four tabs (All, the first category, one from the middle and the last) also passes at 320 × 568 (the narrowest phone), 360 × 800 (a common Android), 430 × 932 (the biggest iPhone), 1024 × 768 (a tablet turned sideways) and 2560 × 1440 (a very large display). With reduced motion the page jumps at once; with normal motion it glides (seen frame by frame, so a jump cannot pass for a glide).
- Logo: from the home page at four device classes, glides (there are stops on the way) to 0, no reload, no history entry; from `/#journey` lands at 0 with a clean address; from `/menu`, `/our-story`, `/zh/menu`, `/zh/our-story`, `/ms/menu`, `/ta/our-story` it lands on the same language's home at 0; Enter on the focused logo; a control-click opens a new tab; reduced motion jumps at once. Pressed while the Menu page is still on its way (held back by the test), the logo ends on the home page of that language at 0, with no history entry added, on a laptop (English and Chinese) and from a phone's menu panel; with the guard taken out of the build the same three tests fail (the visitor ends on Menu) and the fourth (a page that has already arrived must not stop the glide) still passes.
- Console: using the logo and every menu tab on a phone and a laptop, and the Chinese menu and home page, and Menu-then-logo with the Menu page held back, logged no console error or warning from this site (Instagram's own blocked pictures are third-party and not counted).
- Looked at: screenshots of the logo at rest, hovered (white and dark header) and pressed (390 and 320 px wide). At rest it is unchanged, the grown underline is not clipped and the pressed logo (0.97 of its size) does not touch the menu button.
- Other checks: `eslint .` and `tsc --noEmit` clean; Vitest 22 files, 238 tests; integration 5 files, 30 tests; `node scripts/check-sql.mjs` clean (427 statements); `next build`; Vercel's own build of the branch: success for the first commit (`159f6f3`) and for the follow-up with the guard (`cc99527`); the commit that carries this final text is checked after it is pushed.
- The whole browser suite (Chromium, production build, one worker, no retries), four full runs. Every failure was in a test, was explained and fixed, and none was a fault in the site as it was before this work; one real edge in this work's own first version (the logo swallowed a press made while another page was still opening) was found while chasing the hero test and fixed (see "What changed"). **Run 1 (236 tests): 234 passed, 2 failed.** The desktop "logo glides" check measured while the page was still growing (the home page streams in and its pictures arrive late), so it now waits until the page has stopped growing; and the existing "switching the menu category brings the new cards in" check counted a row of cards resting in the last 8 % of the screen, where `Reveal` waits for the next scroll by design (a tab now scrolls the list into that position), so it now looks only at cards above that line. **Run 2 (243): 242 passed, 1 failed:** the hero burger test (see Findings). **Run 3 (247, with the press-while-loading guard): 246 passed, 1 failed:** the reduced-motion Journey test (see Findings). **Run 4 (247 tests, the final tree): all 247 passed.**

### Findings that are not caused by this work

- **A one-frame lag under reduced motion, found by a test (no product change).** The new reduced-motion Journey test failed in one full run, and then in 8 of 60 repeats on its own, always right after the page jumped to a milestone: the script had already written the milestone's new value, but its year still read as hidden. The site's reduced-motion rule turns every transition into a 0.01 ms one (`transition-duration: 0.01ms`), and even a transition that short takes one frame to land, so a style read in the very frame it changed shows the old value. Replayed outside the test: 10 of 40 runs with reduced motion, 0 of 40 with normal motion. A visitor cannot see one frame, so the page was left alone; the test's `putAt` helper now waits until the picture has stopped changing, and 40 of 40 repeats pass on an idle machine and 40 of 40 with three busy loops running.
- **A timing assumption in the existing hero test** ("the burger builds itself as the page arrives, and builds again when you come back to the home page"). It failed once in the second of four full runs (after 12 passes in a row on its own), and in 1 of 8 runs of a stand-alone reproduction on an idle machine. After pressing Menu the test waited for "a heading inside main", and the home page's own heading, still on screen while the Menu page was opening, passed for it; the logo was then sometimes pressed before the Menu page had opened, the visitor never left the home page, and its burger, already built, was never rebuilt. An ordinary link to the home page does the same in that moment (measured with the footer's link: the visitor ends on the home page), so this is not something the logo change introduced. The test now waits for the address `/menu` first (one line, test only); 15 of 15 repeats pass.
- Headless Chromium moves the page by itself when a control-click opens a new tab (with any link, not only the logo), so the new-tab test only asserts that the page was not sent to the top.
- Instagram's own images are blocked by the build container's network (403) and the embed's height changes while it loads, so page heights on the home page vary between runs: tests that scroll a fixed distance clamp to the page end.

### Not done, on purpose

- **The "last press wins" rule has a time limit of 5 seconds.** If the page you asked for has still not arrived after 5 s (a very slow connection) and you then press the logo, the page only glides up and the page you asked for opens a moment later, as it did in the first version of this work. Nothing in the public code can leave a stale note without a page change (the only click handlers that cancel a click are the language links, which do change page, and the logo itself).
- **No "Animations on/off" switch on the site.** It would need strings in four languages (unreviewed translations are not published) and touches many files; the browser's own setting already does this job. Say so if you want one.
- No change to the hero, the mascot or their loops (they were already identical on every screen), and no new dependency.
- The menu's sticky bar still takes about half of a landscape phone's height (211 of 390 px); the heading clears it, but a calmer bar for short screens is a design change that was not asked for.
- Safari, Firefox and real iPhones and Androids were not tested.

### Owner actions

1. **Check your computer's setting.** Windows 11: Settings, Accessibility, Visual effects, turn **Animation effects** on. Mac: System Settings, Accessibility, Display, turn **Reduce motion** off. Then reload the site. If it still looks still with the setting on, send a short screen recording of the page and the browser name, and say which computer.
2. Look at the branch on a real iPhone, an Android phone and a tablet, and in Safari and Firefox, before relying on it.
3. Deploy only when ready: merging to `main` triggers Vercel. No SQL is needed.

## 2026-12-20: Admin sidebar: a collapse / keep-open button, touch screens can navigate again, the rail no longer sticks open

Branch `claude/admin-sidebar-navigation`, from `main` at `bc4afcc`. **Status of the entry above:** released to the live site on 15 Dec 2026 with the owner's go-ahead (`main` = `bc4afcc`; Vercel's production build succeeded; a read-only check of the live site in Chromium at four screen sizes passed 48 of 48). Admin interface only: no SQL, no dependency, no route, no permission, no server action and no environment variable changed.

### What the owner reported, and what was found

- **"I am unable to navigate to the different tabs/pages inside the admin dashboard."** Checked with the production build, a signed-in test admin and every one of the 22 sidebar items, before changing anything:
  - Desktop Chrome with a mouse (1366 × 768): 22 of 22 items opened the right page with the right item lit. The phone drawer (390 × 844): 22 of 22.
  - **Touch screens 1024 px wide or more (a tablet held sideways): no page could be reached except the dashboard and the account page.** At that width the sidebar is the collapsed icon rail, which opened only on mouse hover, on focus, or when pinned. A tap is not hover, and Safari (every browser on an iPad uses Safari's engine) does not focus a button on a tap, so tapping a group icon toggled a section nobody could see: the rail stayed 72 px wide and the links stayed `inert`. The pin button that could have kept it open was itself hidden and unclickable while the rail was collapsed. Reproduced with a click that gives no focus and no hover (what Safari does) at 1024 × 768 and 1180 × 820: fails before, passes after.
  - **Desktop: after clicking a link in the hover-opened rail and moving the mouse back onto the page, the rail stayed open over the page** (256 px), because Chrome focuses a clicked link and any focus held the rail open.
  - Which device and browser the owner uses is not known, so it is not certain that the tablet problem is the one they met; the report asks.
- The other parts of navigation were sound and were left alone: every item points at an existing page, routes and layouts are correct, the active item is the most specific match, and the server checks permission on every page.

### What changed (`src/components/admin/AdminShell.tsx`, `AdminIcons.tsx`)

- **A collapse / keep-open button at the top of the sidebar, under the logo**, visible and usable in both states (label "Keep sidebar open" or "Collapse sidebar", tooltip, hover highlight, `aria-expanded`, `type="button"`, never navigates). Its icon stays in the icon column, so the rail opening under the mouse never moves it away. It replaces the old pin button at the bottom (same cookie `a1_admin_nav=pinned`, so the server still renders the right width with no flash, and an existing "pinned" choice carries over).
- **Kept open:** full labels, the page narrows to make room (left padding 288 px). **Collapsed:** a 72 px icon rail, the page uses the width (104 px), the current page's group icon is highlighted.
- **Hover (mouse only):** resting on the collapsed rail opens it over the page after 90 ms (a mouse that merely crosses it does not flash it open) and leaving closes it after 160 ms (no flicker between items). Pressing "Keep sidebar open" while it is open only because of hover keeps it open. Pressing "Collapse sidebar" with the mouse still on it collapses at once and stays collapsed until the mouse has left once.
- **Touch (no hover):** a tap on a group icon of the collapsed rail opens the rail over the page with that group open; choosing a page, a tap elsewhere or Escape closes it. Decided by "the rail was collapsed when pressed", not by pointer type, so it works however the browser reports the tap.
- **Keyboard:** only keyboard focus (`:focus-visible`) opens the collapsed rail, so a clicked link no longer holds it open after the page changes.
- **A page loaded with the mouse already on the rail** (a refresh): no "enter" ever comes, so before this the rail would not open on hover until the mouse had left and come back. The first mouse move over the rail now counts as arriving.
- **Reduced motion:** the site-wide `prefers-reduced-motion` rule in `globals.css` already cuts every transition to 0.01 ms, the rail's included; now covered by a test.
- Unchanged: the grouping, items, permission filtering, active-item rule, phone drawer, sign-out, styles and colours.

### Tests added

- `tests/e2e/admin-nav.spec.ts` (new, 14 tests): every item pressed from the collapsed rail opened by the mouse (and the rail closes when the mouse leaves), with the sidebar kept open, and on touch screens 1024 × 768 and 1180 × 820 by clicks with no focus and no hover; the phone drawer for every item (it closes after each); the button (never navigates, remembered, no flash after reload, wins over hover, collapses under the mouse); direct addresses, refresh, back and forward and pages below an item keep the right item lit; the keyboard; signed out goes to sign-in; staff see only their items, each works, and a hidden page's address is still refused by the server. Each item checks its URL, its heading, exactly one lit item, no console error, and that the page changed inside the app without a full reload (a mark set on the loaded page survives every move). With reduced motion turned on, the rail and its labels have no transition and the rail reaches full width at once.
- A test-only finding: the test browser keeps a virtual mouse at the top-left corner, over the rail, and Chromium "hovers" it there while the page lays out. In the touch tests that opened the rail by hover and made "tap elsewhere closes it" fail in about 1 run in 6; the touch tests now park the mouse away (40 of 40 pass). A tablet has no mouse; the site code was not changed for this.

### Verification (build container: Chromium only, PostgreSQL 16 locally, production build)

- Before the fix (scratch probes on the old build): desktop mouse 22/22 pages and phone drawer 22/22 worked; touch at 1024 and 1180 px without focus or hover reached no page beyond the dashboard and account (FAIL); on desktop a clicked link held the rail open at 256 px after the mouse left (FAIL).
- After the fix: `tests/e2e/admin-nav.spec.ts` 13/13 passed in repeated runs, then 14/14 with the no-reload and reduced-motion checks added (three runs on the final build: 14, 13 + a reduced-motion check that read the width one frame early and now waits up to 150 ms (10 of 10 since), 14); the "tap elsewhere closes it" test 40/40 in a loop (an earlier flake was Playwright's virtual mouse resting at (0,0) over the rail, so the touch tests park it away first).
- `npx eslint .` clean, `npx tsc --noEmit` clean, Vitest 22 files / 238 tests passed, `node scripts/check-sql.mjs`: 427 statements, no schema errors.
- Full e2e suite on the production build: 260 passed, 0 failed, 0 skipped (9.6 min, Chromium, workers 1, no retries), the new admin-nav tests included. On the final build (with the first-move fix): 261 passed, 0 failed, 0 skipped (9.6 min; the one extra is the reduced-motion test).
- Integration tests: 5 files, 30 tests passed (local PostgreSQL 16).
- Back and forward were then added to the no-reload check (the mark is set after the refresh, then must survive a sidebar move, back and forward): `admin-nav.spec.ts` 14/14 twice more.
- What the rest of the suite covers for the admin (so it is clear what was not re-tested by hand): `admin-flow.spec.ts` (first sign-in with MFA and password change, sign-in with a code, every admin page renders, recording a manual sale with server-side totals, recovery codes, log out ends the session) and `security.spec.ts` (signed-out redirects and 401s, CSRF, headers, no public sign-up, staff refused admin-only pages, an upload whose content does not match its type is refused, audit export refused to staff, account lock-out). **Not covered by any test this round:** a successful photo upload, saving the settings page, and editing or deleting records other than a sale.

### Not done, on purpose, and limits

- Not tested on a real iPad, in Safari or in Firefox: the "click without focus or hover" test stands in for Safari's tap. The live admin was not tested (no credentials, and it holds real data).
- The rail opens over the page on hover or tap rather than pushing it, so the page does not jump; "Keep sidebar open" is the way to have it beside the page.
- Tablets held upright (under 1024 px) keep the drawer, as before.

### Owner actions

1. Say which device and browser you use for the admin (for example "iPad, Safari" or "Windows laptop, Chrome"), so the fix can be confirmed against what you saw.
2. Deploy only when ready: merging to `main` triggers Vercel. No SQL is needed.

## 2026-12-25: Visual enhancement, a 3D burger, one motion setting, privacy and policies, and the handover file

Branch `claude/premium-motion-3d-policies`, from `main` at `194634c`. **Status of the entry above:** released to the live site on 21 Dec 2026 with the owner's go-ahead (`main` = `194634c`). **This entry was released to the live site on 26 Dec 2026 (Singapore time)** with the owner's go-ahead. No SQL and no new environment variable. Five packages the owner asked for were added (`gsap`, `@gsap/react`, `three`, `@react-three/fiber`, `@react-three/drei`, plus `@types/three` for development).

**From this round on, [`handover.md`](handover.md) is the first file to read** (a permanent requirement of the owner): goals, everything done with its files and tests, failed attempts, decisions with their trade-offs, the analysis of the owner's five videos, the legal status, test results, open issues and next steps. This entry is only the summary.

### What changed

- **Look, without a redesign.** Header, content and footer share two edges at every width; empty bands removed; page headers, empty lists and dishes without a photo look the same everywhere; two dishes to a row on phones; a new footer. The first phone screen holds picture, headline, text and both buttons at the height a phone's browser really leaves.
- **One "Motion & 3D" setting**, on by default, in the footer, remembered, the same on every page and language, applied before the first paint. Without a choice the device's "reduce motion" setting is respected.
- **The hero burger is a real 3D object** in the same cartoon style (`src/components/site/burger3d/`). It loads after the page, draws only when something moves and can be seen, and the drawing stays as the fallback.
- **Small interactions**: cards and main buttons lean towards the mouse, a warm lamp over Our Journey, page outlines instead of a spinner, help while the contact form is filled in.
- **Privacy**: the policy, terms and notices describe what the site really does; enquiries and voucher codes are now deleted when the policy says so (`src/lib/retention.ts`); the answer about statistics can be changed at any time, and the question no longer covers the first screen. `docs/PRIVACY_GUIDE.md` is new, for the owner and staff.
- **Accessibility**: 0 findings of axe-core on 15 public and 17 admin pages at two sizes; readable small red text; the site can be read, and the contact form sent, without JavaScript.
- **Older faults found and fixed on the way**: the promised deletions did not happen; a button on the outlet map was ignored while the map was zooming; the Instagram post pushed the page when it arrived; nothing happened on screen for up to 2.6 s after choosing a dish on a slow connection.

### Verification (build container: Chromium only, PostgreSQL 16 locally, production build, code of `a194961`)

Build, lint and types clean; unit 309 of 309; integration 33 of 33; SQL check 428 statements without errors; browser tests 350 of 350 (261 before). Home page as fast as the live version up to the moment it can be read and used; the 3D part (220 KB) follows afterwards. Details, speed table and limits in `handover.md`, section 9.

**Not covered:** Safari, Firefox, real phones, a real graphics chip, and the live admin.

### Release (26 Dec 2026, about 03:05 Singapore time)

`main` moved forward from `194634c` to `e218173` (the tested code; only documents and one comment changed after `a194961`). Vercel's production build succeeded. The live site was then checked read only at five screen sizes: 85 of 85 checks passed (new features, 12 more pages, closed doors). The logo and menu tabs passed at each of four sizes, spread over two runs, because Vercel's protection against bots spoiled a first try. From a second network, 13 pages answered. What happened and how to check calmly is in `handover.md`, sections 5, 9 and 12.

**Found in the pictures of the live site, corrected, and released on 27 Dec 2026 (Singapore time) with the owner's go-ahead:** on touch phones 320 px wide (360 px in Tamil) the words of "Allow anonymous analytics" stood out of their button above and below. One rule in `ConsentBanner.tsx`; the test for it now looks at the height as well. A sweep over every button of 10 public pages in four languages and of 33 admin pages found no other. Repeated with the correction: 350 of 350 browser tests, 309 of 309 unit tests, 33 of 33 integration tests, types, lint, SQL check and production build. On the live site afterwards (`main` = `a4d7ac8`): the button right in 8 of 8 views, and 38 of 38 of the general checks at phone and laptop size.

### Owner actions

1. Set a public e-mail address for privacy questions (Admin → Settings). The law asks for one.
2. ~~Decide about the release.~~ Approved on 26 Dec 2026 (Singapore time).
3. Everything else is listed in order in `handover.md`, section 11.
