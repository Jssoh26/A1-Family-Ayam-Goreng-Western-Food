# Security

This document explains how the A1 Family website and admin platform protect the business's data, and where the limits are. **No system is completely secure.** The goal is defence in depth, keeping access as small as possible, and making misuse visible in the audit log.

To report a vulnerability, contact the business privately (see the Contact page) rather than opening a public issue.

## Architecture boundaries

- **The browser never talks to the database.** All reads and writes go through Server Components, Server Actions or Route Handlers on the server (`src/lib/db.ts`, marked `server-only`).
- **Restricted runtime role.** The app connects as `a1_app`, which is not a superuser and has no `BYPASSRLS`. Row-level security is enabled on every table in schema `app`, with policies for `a1_app` only. `PUBLIC`, and therefore Supabase's `anon` and `authenticated` roles, has no privileges on these tables. The owner/`postgres` connection is used only by `npm run migrate`.
- **Secrets stay server-side.** The following are read only by `src/lib/env.ts` and are never sent to the client:
  - `DATABASE_URL`
  - `APP_ENCRYPTION_KEY`
  - `ANTHROPIC_API_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (used only for Storage)
  - `RESEND_API_KEY`
  - `TURNSTILE_SECRET_KEY`
  - `CRON_SECRET`

  Only `NEXT_PUBLIC_*` values are public (the Maps browser key and the Turnstile site key), and both are designed to be public.
- **No secrets in the repository.** `.env*` is git-ignored, except `.env.example`, which holds placeholders only.

## Authentication

| Control | Implementation |
|---|---|
| No public sign-up | Accounts are created only by an admin (`/admin/users`) or with `npm run create-admin`. The `user` role is refused admin access at sign-in. |
| Password hashing | Argon2id (m = 19 MiB, t = 2, p = 1) via `@node-rs/argon2` |
| Password policy | At least 12 characters, at least 3 character classes, common passwords rejected, must not contain the user's name or email. The same policy is enforced on the server and shown by the client strength meter. |
| Brute force | Progressive lockout after 5 failures (15 min, doubling, max 24 h). Per-email limit of 10 per 15 min, including unknown emails. Per-IP limit of 30 per 15 min. Errors are generic, and a dummy hash is checked for unknown accounts to even out timing. |
| Sessions | 256-bit random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie, named `__Host-a1_session` in production. Only its SHA-256 is stored. Sessions expire after 30 minutes idle or 12 hours at most. The token is rotated at privilege changes. Users can sign out everywhere. Nothing sensitive is kept in `localStorage`. |
| MFA | TOTP (RFC 6238; any authenticator app). Required for admins (setting `security.require_admin_mfa`) and enrolled on first sign-in. The secret is encrypted with AES-256-GCM. Codes cannot be reused (step replay protection). 8 one-time recovery codes are stored as SHA-256 hashes. |
| Forced password change | Accounts created with a temporary password must set their own before reaching the panel. |
| Reset and invite links | Single-use random tokens, stored hashed. Invites expire after 72 h, resets after 30 min. Using one signs out all sessions. "Forgot password" always gives the same answer and is rate-limited. |
| Account changes | Role or status changes revoke the user's sessions. Admins cannot change their own role or status, and the last active admin cannot be removed. |

## Authorisation (RBAC)

- Roles are `admin`, `staff` and `user`, with permissions held in `app.role_permissions` (see the matrix on `/admin/users`).
- **Every** admin page, Server Action and API route checks permissions on the server: `requirePage`, `requireAction` and `requireApi` in `src/lib/auth/guard.ts`. Hiding navigation items is cosmetic only.
- `src/proxy.ts` redirects visitors with no session cookie away from `/admin` as a convenience. It is **not** the security boundary.
- Denied attempts are written to the audit log and appear on `/admin/security`.
- The admin sidebar remembers whether it is kept open ("Keep sidebar open") in a cookie `a1_admin_nav` (path `/admin`, value `pinned`, one year). It holds no identity, session or permission data and grants nothing.

## Request protection

- **CSRF.** Server Actions use Next.js's built-in Origin/Host check. Admin API routes reject state-changing requests that lack a same-origin `Origin` header (`isSameOrigin`). Cookies are `SameSite=Lax`.
- **Content Security Policy.** A per-request nonce with `strict-dynamic`. Also `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'` and `form-action 'self'`.
- **Other headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, HSTS (2 years), `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. Admin responses also send `no-store` and `noindex`.
- **Input validation.** Zod schemas on the server for every action. Money is parsed as integer cents with strict formats (malformed separators are rejected). SQL is always parameterised (`postgres` tagged templates).
- **Contact form.** Honeypot field, a signed time-trap token, a rate limit per hashed IP, optional Cloudflare Turnstile, and explicit consent. Visitor IPs are stored only as an HMAC.

## File uploads and documents

- Type is checked by **magic bytes**, not the browser's claim. Only JPEG, PNG, WebP and PDF are accepted. SVG and HTML are rejected.
- PDFs containing JavaScript, embedded files or launch actions are rejected.
- Size limit comes from settings (default 10 MB). Uploads are rate-limited (60/h per user).
- Files are stored under random names in a **private** bucket path (`private/documents/...`). They are served only through `/api/admin/documents/[id]/file` after a permission check, with `Content-Security-Policy: sandbox` and `nosniff`.
- `/media/*` serves only `public/...` images (menu photos), never documents.
- **Menu photos** (Admin → Menu; actions in `src/app/admin/(panel)/menu/actions.ts`):
  - Every action requires `menu.manage` on the server. Staff with `menu.view` see no forms; a form submitted with a staff session is refused (tested).
  - Each photo is checked by magic bytes and size (4 MB) before it is stored; the browser's own check is only a convenience.
  - Replacing a photo saves the new file first, and deletes the old one only once the database points to the new one. If anything fails, the newly stored file is removed and the old photo stays.
  - Library photos (`/brand/menu/…`) can be attached only if they are listed in `src/lib/photo-library.ts`. Removing one from a dish never deletes the file.
  - Every upload, replace, detail change, attach, cover change and removal is audited.
- SHA-256 de-duplication. Retention period comes from settings.

## AI receipt processing

- Claude is called **only from the server** (`src/lib/ai/extract.ts`). The API key is never exposed.
- Documents are treated as **untrusted input**:
  - The system prompt instructs the model to treat document text as data.
  - The model has **no tools**.
  - Output is forced into a strict JSON schema.
  - Prompt-injection attempts are reported as "issues", never executed.
- Results are validated deterministically (`src/lib/ai/validate.ts`): dates, totals, line arithmetic, confidence and currency. Warnings are shown; numbers are never "fixed".
- **Nothing is auto-approved.** An extraction only becomes a sale or expense when a user with `documents.approve` reviews and edits the form and approves it. Duplicate detection (file hash and transaction fingerprint) needs an explicit override.
- Rate limits: 30 extractions per hour per user, and 300 per day across the system. A settings switch (`ai.extraction_enabled`) turns the feature off.
- **Translation suggestions** (`src/lib/ai/translate.ts`) follow the same pattern:
  - Server only, no tools, a strict schema, and the English text treated as data.
  - The model is told not to add facts or halal or certification claims, and to keep names, prices, codes and addresses as written.
  - Same switch (`ai.extraction_enabled`) and the same shared rate limits.
  - Suggestions are saved only as **drafts** marked "AI". Publishing an unedited AI draft requires ticking "Checked by a fluent speaker". Nothing is published automatically.
- The **Google menu screenshot import** (`src/lib/ai/menu.ts`, `src/lib/menu-imports.ts`) follows the same rules: no tools, a strict schema, the image treated as data, the same rate limits and switch. Its output is a list of review lines; nothing changes on the menu until a user with `menu.manage` ticks lines and applies them. New dishes are created as unpublished drafts. Recorded sales keep their own price snapshots, and outlet price changes are kept in `outlet_menu_price_history`.

## Third-party integrations

- **Google reviews** use the official Places API (New) from the server only (`src/lib/google-reviews.ts`). The key is never sent to the browser, and review text is not stored in our database: it is cached for at most 6 hours, then fetched again. Admins can hide or feature a review; only the review's ID and that choice are stored.
- **Instagram** uses the official Instagram API (`src/lib/instagram.ts`); nothing is scraped. Access tokens are checked against the account before they are saved, stored encrypted (AES-256-GCM), never returned to the browser and never logged (request URLs containing them are not logged). Images are fetched only from Instagram's CDN hosts and checked by their magic bytes before being stored. Pagination links are followed only back to `graph.instagram.com`.
- **Maps:** the outlet map uses Leaflet (bundled, no CDN script) with map tiles from OneMap, the Singapore Land Authority's free public map service. No API key is involved. The browser loads tile images from `www.onemap.gov.sg`, so visitors' IP addresses reach OneMap as with any image host. "Get directions" opens Google Maps in a new tab.
- **Public holidays** are entered by admins (`outlets.manage`), never fetched automatically. On a listed date with no hours entered for an outlet, the site says "Hours may differ" instead of guessing.

## Financial integrity

- Sales and expenses are **never deleted**. Database triggers block edits to financial fields of recorded sales and lines. Corrections void the original (kept, with a link) and record a new one. Refunds and adjustments are separate signed records.
- Each sale line snapshots its **unit price and cost at the time of sale**. Later menu price or cost changes never alter history, and price and cost changes are kept in history tables with who and why.
- CHECK constraints re-verify totals (`total = subtotal − discount`, `line_total = round(qty × price, 2)`) even if the app had a bug.
- Dashboards show **"Incomplete data"** instead of a profit figure when any sale in the period lacks a cost.

## Audit log

- `app.audit_logs` is **append-only**. `a1_app` has `INSERT`/`SELECT` only, and a trigger rejects `UPDATE`/`DELETE` for every role, including the owner. There is no edit or delete in the admin interface.
- Logged events include:
  - sign-ins, failures and lockouts
  - MFA and password events
  - permission denials
  - all creates and changes to sales, expenses, menu prices and costs, promotions, users, settings and content
  - document views and approvals
  - viewing a customer enquiry's personal data
  - exports
- Metadata is sanitised: keys that look like credentials (password, token, secret, otp, …) are redacted before storage. Passwords, tokens and keys are never logged.

## Privacy (PDPA)

- **Language choice** is remembered in one cookie, `a1_locale` (the language code only, 1 year). It is set only when a visitor picks a language other than English, and removed when they switch back to English. No account or personal data is involved. It is listed in the Privacy Policy.
- Analytics are **opt-in**. Nothing is recorded before consent, the data is anonymous with no cookies, and menu clicks are labelled as interest, never as purchases. "Yes" and "no" look the same in the first-visit notice, and the answer can be changed at any time under "Your choices" in the Privacy Policy; a "no" also erases the tab's random id.
- **Everything the site keeps in a visitor's browser** is named in `src/lib/browser-storage.ts` (plus the language cookie and the motion setting) and listed in the Privacy Policy. A unit test fails if the code starts to store something else.
- **Dish popularity** (`src/lib/dish-opens.ts`, `src/lib/popularity.ts`, table `menu_item_opens`):
  - Rankings are computed only from rows the **server** writes. The browser sends one "dish page opened" event with a random event id; it can't send a count or a rank, and extra fields are ignored.
  - The server counts an event only if: the visitor accepted analytics; the request is same-origin (CSRF check), not a prefetch, and has a normal browser user agent (bots, scripts and headless browsers are dropped); the visitor is **not signed in as staff/admin** (the session cookie is checked against the database); the dish is published; the same visit hasn't opened that dish in the last 30 minutes (advisory-locked, so parallel requests can't race it); the event id hasn't been seen; and per-visit (40/h) and per-network (120/h) limits hold.
  - The visit id is stored only as a keyed hash (HMAC) and cleared after 25 months; no IP address, user agent, location or account is stored with an open. The table is append-only for the app role (no edit or delete of recorded opens), RLS is on, and `anon`/`authenticated` have no access.
  - Failures are swallowed: the endpoint always answers 204 and the public pages fall back to staff picks, so tracking can never break browsing.
  - Limits: no automatic defence is perfect. A determined person with many browsers or networks, each clicking over time, could still nudge a ranking; the minimum of 3 opens from 2 different visits, per-visit and per-network limits, and the audit-friendly raw rows (the admin can see the counts and visits) are the proportionate safeguards.
- Customer phone numbers used for promotion limits are stored only as a keyed HMAC, and even that is replaced by a random label 12 months after the promotion ended.
- Retention clean-up runs from `/api/cron/maintenance`, protected by `CRON_SECRET`. The periods live in one place (`src/lib/retention.ts`), and the Privacy Policy prints them from there. If one rule fails, the others still run and the job answers 500.
- Answering requests about personal data, and what to do if data may have leaked: `docs/PRIVACY_GUIDE.md`.

## Verified by tests

Run on 2026-12-10 against a local PostgreSQL 16 database and a production build (`next start`). See `PROJECT_LOG.md` for results.

- **Unit:** money parsing, the RFC 6238 TOTP vector, password policy, metadata redaction, CSV formula-injection guard, AI validation.
- **Integration (as `a1_app`):** non-superuser role; RLS on all tables; no `PUBLIC` grants; audit log update/delete blocked; financial-field edits and sale deletes blocked; price changes don't alter recorded sales; 10 concurrent redemptions of a limit-1 code produce exactly 1; phone stored only as a hash.
- **End-to-end:**
  - unauthenticated `/admin` redirects and API 401s
  - CSRF rejection, including with a valid session
  - staff 403 on admin-only pages and exports, with denials audited
  - forced MFA enrolment and password change
  - wrong TOTP rejected; recovery codes are single-use
  - lockout after 5 failures
  - spoofed-type and SVG uploads rejected
  - security headers present; no public sign-up route

## Known limitations and recommendations

- **Staff sign-in attempts and the audit log have no automatic end.** The app's database role may not delete them, so that nobody can hide their tracks. A clean-up after a fixed time needs a decision by the owner and a migration.
- **MFA enrolment trusts first use.** Whoever first signs in with a new admin's temporary password enrols the authenticator. Deliver temporary passwords and invite links over a separate trusted channel.
- **No QR code** on the MFA set-up page (to avoid a dependency). Users tap the `otpauth://` link on their phone or type the setup key.
- **Rate limits live in Postgres.** They are adequate for this scale but are not a DDoS defence. Put the site behind Vercel or Cloudflare protections.
- **Experiments (A/B tests)** are a data-model foundation only. They are not yet wired into public pages, and the admin labels them as such.
- **Email delivery** (invites and resets) needs `RESEND_API_KEY`. Without it, admins copy the one-time link from the screen.
- **Translations are first drafts.** The fixed website text in Chinese, Malay and Tamil (`src/i18n/messages/`) was written without a native-speaker review. Promotion terms, the Privacy Policy and the Terms stay in English. Have fluent speakers check the drafts before relying on them.
- **Third-party services** (Supabase, Vercel, Anthropic, Google Maps, Cloudflare) have their own security and data-processing terms. Review them for PDPA purposes.
- **Google and Instagram terms** could not be read from this build environment (their developer sites were blocked), so the 6-hour review cache, the 4★ filter and the Instagram image copies follow a conservative reading. Check the current Google Maps Platform and Meta Platform Terms before going live.
- Keep dependencies updated (`npm audit`) and rotate `APP_ENCRYPTION_KEY` and API keys if they are ever exposed. Rotating `APP_ENCRYPTION_KEY` requires every user to re-enrol MFA and to paste the Instagram tokens again.
