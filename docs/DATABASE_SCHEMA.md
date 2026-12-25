# Database schema

PostgreSQL 15+ (Supabase in production). The authoritative source is `supabase/migrations/*.sql`, applied in order by `npm run migrate`. Each file is checksummed in `app_meta.schema_migrations`, and an edited, already-applied file aborts the run. **Never edit an applied migration. Add a new one.**

| Migration | Contents |
|---|---|
| `…0001_core.sql` | Schema `app`, role `a1_app`, helper functions, users/roles/permissions, sessions, auth tokens, login attempts, rate limits, audit log (+ immutability triggers) |
| `…0002_business.sql` | Outlets, menu (+ images, price/cost history, outlet availability), payment methods, sales and lines, adjustments, expenses (+ categories, suppliers), documents and AI extractions, promotions (+ links, redemptions), reviews, enquiries, settings, content versions, timeline, media features, social posts, experiments, analytics events |
| `…0003_security.sql` | RLS on every table, grants for `a1_app`, append-only revocations, the sales financial-field trigger |
| `…0004_reference_data.sql` | Roles and permission matrix, payment methods, expense categories, settings, verified business facts, timeline, press features, the menu transcription (placeholders, no prices) |
| `…0005_expense_category_description.sql` | Optional `description` on expense categories |
| `20261214000001_dish_popularity.sql` | `menu_categories.course` / `rank_by_popularity`, and the append-only `menu_item_opens` table (schema only) |
| `20261214000002_menu_photos.sql` | Data only: attaches seven supplied dish photos to matching dishes |
| `20261214000003_dish_catalogue.sql` | Data only: adds the other 17 dishes from the owner's photo ZIP (with photos) and an "Aglio Olio & Carbonara" category |

## Conventions

- **Money:** `numeric(12,2)` in SQL and integer cents in TypeScript (`src/lib/money.ts`). Floats are never used. postgres.js returns numerics as strings, which go through `toCents()`.
- **Time:** `timestamptz`, stored in UTC. Reporting periods are computed in Singapore time (UTC+8) in `src/lib/periods.ts`.
- **IDs:** `uuid` primary keys. Human-friendly references come from sequences via `app.next_ref(prefix, seq)`: `S-000123` sales, `E-…` expenses, `ADJ-…` adjustments, `DOC-…` documents, `R-…` redemptions.
- **Timestamps:** `created_at`, and `updated_at` maintained by the `app.touch_updated_at()` trigger.
- **Soft states, not deletes:** sales and expenses are `voided`, promotions are `archived`, documents have `deleted_at`, and redemptions are `reversed`.

## Access model

- The app connects as **`a1_app`** (LOGIN, not superuser, no BYPASSRLS). The migration owner (`postgres`) is used only for migrations.
- **RLS is enabled on every table.** Each table has one policy, `a1_app_all_<table>`, for `a1_app`. Every other non-owner role is denied by default.
- `PUBLIC`, `anon` and `authenticated` have **no** privileges on schema `app`. The schema is not exposed through Supabase's REST API.
- Application RBAC (admin/staff/user → permissions) is enforced in the server before queries run. The database adds the guarantees below as a second layer.

**When adding a table in a new migration:** enable RLS, create the `a1_app` policy and grant only the DML the app needs. Copy the pattern in `0003_security.sql`, because its loop ran only for the tables that existed then. `tests/integration/db.test.ts` fails if any `app` table lacks RLS.

## Database-enforced guarantees

| Guarantee | Mechanism |
|---|---|
| Audit log is append-only | `a1_app` lacks UPDATE/DELETE. Triggers `audit_logs_no_update` / `audit_logs_no_truncate` raise for **every** role. |
| Sale lines, login attempts, content versions and AI extractions are append-only | UPDATE/DELETE revoked from `a1_app` |
| Recorded sales can't have financial fields changed | Trigger `sales_protect` (`app.protect_sales_financials`). Voided sales can't be reinstated. |
| Sales, expenses, adjustments, price/cost history, redemptions and documents can't be deleted | DELETE revoked from `a1_app` |
| Totals are consistent | CHECK: `total_amount = subtotal − discount_total`; `line_total = round(quantity × unit_price, 2)`; non-negative amounts |
| Roles, permissions and payment methods are fixed | INSERT/UPDATE/DELETE revoked (change via migration) |
| Promotion codes are unique | Unique index on `promotions.code`. Redemption locks the promotion row (`FOR UPDATE`) and re-checks limits in the same transaction. |
| An active outlet has an address | CHECK on `outlets` |

## Tables

### Identity and security

- **roles** (`admin`, `staff`, `user`), **permissions** (27 permission ids), **role_permissions**.
- **users**:
  - `email` (lower-case, unique); `password_hash` (Argon2id); `role_id`; `status` (`pending`/`active`/`disabled`); `must_change_password`.
  - MFA: `mfa_enabled`, `mfa_secret_enc` (AES-256-GCM), `mfa_recovery_hashes` (SHA-256 JSON array), `mfa_last_used_step` (replay guard).
  - Lockout: `failed_login_count`, `locked_until`.
- **user_sessions**: `token_hash` (SHA-256 of the cookie), `mfa_verified`, `idle_expires_at`, `expires_at`, `revoked_at` + reason, ip, user agent.
- **auth_tokens**: invite/reset tokens (hash, purpose, expiry, `used_at`).
- **login_attempts**: success or failure with reason. Append-only.
- **rate_limits**: fixed-window counters (`app.rate_limit_hit()`).
- **audit_logs**: `occurred_at`, actor id and label, `action`, resource type/id, `outcome` (`success`/`failure`/`denied`), ip, user agent, sanitised `metadata`.

### Menu and outlets

- **outlets**:
  - `status` is one of `pending_verification`, `active`, `inactive`, `archived`. Only `active` outlets appear publicly.
  - Fields: address, unit, postal code, lat/lng, `opening_hours` JSON, Google Maps/Business URLs, `verified_at`/`verified_by`.
- **menu_categories**, **menu_items** (categories also carry `course`, `main`/`side`/`drink`, which decides which ranking a dish belongs to, and `rank_by_popularity`, which lists the category's most-opened dishes first on the website menu):
  - Pricing: `price` (nullable means "Ask at stall"), `promo_price`, `current_cost`, `cost_is_estimate`.
  - Flags: `status` (`draft`/`published`/`archived`), `is_available`, `needs_verification`.
- **menu_item_images**:
  - `storage_path` is either an upload under `public/menu/` (served by `/media/…`) or a supplied photo that ships with the site under `/brand/menu/…` (see `docs/ASSETS.md`; listed in `src/lib/photo-library.ts`).
  - Also: alt text, `is_real_photo` (false means the website shows an "Illustrative photo" label), cover flag, optional `width`/`height`, `display_order`.
  - The website shows the cover photo, or the first photo if no cover is set.
  - Removing a `/brand/` photo from a dish never deletes the file.
  - Migration `20261214000002_menu_photos.sql` attached the seven supplied photos whose printed names match a dish. It is data only: no schema change.
- **menu_item_price_history** / **menu_item_cost_history**: `effective_from`/`effective_to`, value, reason, `changed_by`. A change closes the open row and inserts a new one.
- **outlet_menu_availability**: per-outlet availability override.
- Outlets also carry `public_notice`, `temporarily_closed` + `closed_until`, and `map_embed_url` (no longer used or edited since Dec 2026: the website map is built from `latitude`/`longitude`; the column is kept so old values are not lost).
- `public_holidays` (on_date PK, name): the holiday calendar admins keep in Admin → Outlets → Public holidays. On a listed date with no `outlet_hour_exceptions` row for an outlet, the website shows "Hours may differ".
- `instagram_posts.video_url` / `video_url_at` / `product_type`: the official API's temporary video file link (used for on-site playback until it expires; the official embed is the fallback) and whether a video is a Reel.
- **outlet_menu_availability** also holds an optional outlet `price` (NULL = the standard price) and `updated_by`. **outlet_menu_price_history** records every outlet price change (`effective_from`/`effective_to`, reason, `source_import_id`); `a1_app` cannot delete from it.
- **menu_imports** / **menu_import_lines**: Google menu screenshots (private storage under `private/menu-imports/`) read by Claude, and one review line per difference (`kind`: new/updated/unchanged/removed) with the admin's `decision` and final values. Lines change nothing until an admin applies them; new dishes are created as drafts needing verification, and "removed" only marks a dish unavailable at that outlet.
- **outlet_hour_exceptions**: one row per outlet per date (`on_date`), either `is_closed` or replacement `open_time`/`close_time`, with a public `note`. Used for public holidays and special occasions.

### Sales and finance

- **payment_methods**: cash, PayNow, NETS, card, CDC, delivery, other.
- **sales_transactions**:
  - Identity and timing: `txn_no`, `outlet_id`, `occurred_at`, payment method, reference no.
  - Amounts: `subtotal`, `discount_total`, `tax_total`, `total_amount`.
  - Cost: `total_cost`, `cost_complete`.
  - State and source: `status` (`completed`/`voided`); `source` (`manual`/`document`/`pos_import`); `source_document_id`; `corrected_from_id`; `dedupe_hash`; `voided_*`.
- **sales_transaction_items**:
  - Snapshots: `unit_price` and `unit_cost` at the time of sale, `line_total`, `line_cost`, `cost_source` (`menu_history`/`document`/`manual`/`unknown`).
  - `item_name` is snapshotted too.
- **financial_adjustments**: refunds, corrections and write-offs with signed `revenue_amount` and `cost_amount`, a reason, and an optional link to a sale.
- **expense_categories**: `kind` decides the profit treatment:
  - `direct_cost`: ingredients and packaging. Counts as COGS only under the *purchases* method.
  - `operating`: reduces net profit.
  - `capital`: excluded from profit.
- **suppliers**, **expenses**: `amount` (incl. tax), `tax_amount`, category, supplier, receipt document, `status` (`recorded`/`voided`), `dedupe_hash`.

### Documents and AI

- **documents**:
  - File: original filename, sniffed MIME type, size, `sha256` (de-dup), private `storage_path`.
  - Workflow: `status` (`uploaded` → `processing` → `needs_review` → `approved`/`rejected`, or `failed`), `retention_until`, `deleted_at`.
- **document_extractions**: one row per attempt, holding model, status, `result` JSON, validation `warnings`, token counts, duration and who ran it. Append-only, so the full history is kept.

### Promotions

- **promotions**:
  - Basics: `code` (unique, `A-Z0-9`); `promotion_type` (7 kinds); `discount_type` (`percentage`/`fixed_amount`/`free_item`); `discount_value`; `free_item_id`; `min_spend`; `max_discount`.
  - Window and scope: `starts_at`/`ends_at`, outlet and item scope.
  - Limits: `total_redemption_limit`, `per_customer_limit`, `first_time_only`.
  - Lifecycle: `status` (`draft`/`active`/`paused`/`ended`/`archived`); `is_public`; `terms`.
- **promotion_outlets**, **promotion_categories**, **promotion_items**: the scope links.
- **promotion_redemptions**: `redemption_ref`, outlet, `customer_ref_hash` (HMAC of the normalised phone number, never the number), order and discount amounts, `status` (`confirmed`/`reversed`).

### Website content

- **site_settings**: key → JSON value, with an `is_public` flag. Only public keys reach the website. Holds business facts, contact details, social URLs, feature switches, the COGS method and the MFA policy.
- **content_entries** / **content_versions**: draft JSON, `published_version`, and an immutable version history (publish and revert each create a new version).
- **timeline_entries**: the Our Journey timeline. A `published` entry requires `verified`. One optional photo (`image_path` under `public/journey/`, `image_alt`, `image_caption`, `image_credit`); a CHECK refuses a photo unless `image_is_real` is set and it has alt text, so only real photographs can be attached.
- **media_features**: "Featured in" articles (Tidbits 2019, AHAT 8 Dec 2012).
  - Date: `published_on` + `date_precision` (`day`/`month`/`year`) + `date_verified`. The site shows a date only when verified, and only to its precision.
  - Optional `logo_path` (`/brand/press/…` shipped with the site, or `public/press/…` in storage) with `logo_alt`.
  - Optional `thumbnail_path` + `thumbnail_alt`, allowed only with a recorded `thumbnail_permission` (CHECK).
- **social_posts**: links to Instagram/Facebook posts chosen by an admin. Content is never scraped.
- **reviews**:
  - Source: `source` (`google`/`facebook`/`instagram`/`direct_testimonial`), `source_url`, `permission_note`.
  - Content: author display name, rating, text, review date.
  - Publication: `is_verified` (+ `verified_by`), `is_published` (a CHECK requires verified before published).
- **google_review_moderation**: admin hide/feature flags keyed by Google's review resource name (`places/…/reviews/…`). Google review text is never stored: it is fetched live from the Places API and cached for at most 6 hours.
- **integration_status**: last attempt, last success and last error per external integration (e.g. `google_reviews:<outlet id>`), shown in the admin.
- **instagram_accounts**: the two official accounts, the encrypted access token (`token_ciphertext`, never sent to the browser), token expiry/refresh times, sync status and last error.
- **instagram_posts**: posts returned by the official Instagram API (deduplicated on `ig_media_id`), a locally stored image under `public/instagram/`, real like/comment counts with `metrics_at`, admin `is_hidden`/`is_featured`/`priority`, and `removed_at` when a post disappears from the account.
- **translations**: reviewed Chinese, Malay and Tamil text for admin-edited website content (one row per `resource_type` + `resource_id` + `field` + `locale`).
  - `resource_type`: `content`, `menu_category`, `menu_item`, `timeline_entry` or `promotion`.
  - `draft_value` (+ `draft_is_ai`) is work in progress and never shown publicly.
  - `published_value` is shown only while its `source_hash` matches a hash of the current English text. When the English is edited, the site falls back to English until the translation is updated and published again.
  - Dish names, prices, addresses and promotion codes are not translatable fields.
  - RLS with the `a1_app` policy; no access for `anon`/`authenticated`.
- **menu_item_opens**: one row per qualifying "dish opened" interaction; the source of every popularity ranking and count.
  - Columns: `event_key` (unique: a re-sent event can't count twice), `menu_item_id` (set to NULL if the dish is ever deleted), the dish's `item_slug`, `item_name`, `category_name` and `course` as they were at the time, `visitor_hash` (keyed hash of a random per-tab id, never the id itself), `device`, `opened_at`.
  - Written only by the server (`src/lib/dish-opens.ts`) after validation and de-duplication: same visit and same dish within 30 minutes counts once; bots, scripted clients, prefetches, signed-in staff and cross-site posts are ignored; per-visit and per-network hourly limits apply.
  - `a1_app` can SELECT and INSERT, and UPDATE only `visitor_hash` (cleared after 25 months by the maintenance cron). No edits or deletes of recorded opens.
  - Indexes on `opened_at`, `(menu_item_id, opened_at)` and the de-duplication lookup. RLS with the `a1_app` policy; no access for `anon`/`authenticated`.
- **customer_enquiries**: contact-form submissions, consent timestamp, `ip_hash` (HMAC), status, handler.
- **experiments**, **analytics_events**: the consented, anonymous event stream (`event_type` from a fixed list, `path`, optional menu item/category/outlet/promotion ids, a random per-browser-session `visitor_id`, experiment variant). Clicks are interest signals, never purchases.

## Retention (cron `/api/cron/maintenance`, rules in `src/lib/retention.ts`)

| Data | Kept for |
|---|---|
| Rate-limit windows | 2 days |
| Analytics events, and `visitor_hash` on `menu_item_opens` | 25 months |
| Enquiries, whatever their status | 2 years after `handled_at` (or `created_at` if nobody has handled them) |
| `customer_ref_hash` on `promotion_redemptions` | 12 months after the promotion's `ends_at`. It is then replaced by a random label (`removed:<uuid>`), one per customer and promotion, so amounts and "different customers" stay right |
| `login_attempts`, `audit_logs` | No end: `a1_app` may not delete from them, on purpose |
| Expired sessions and auth tokens | 30 days |
| Uploaded documents | `retention_until` is set from `documents.retention_days` (default 1826 days, about 5 years, per IRAS record-keeping guidance; confirm with your accountant). This is recorded per document, but no automatic deletion job runs for documents yet. |

Promotions past `ends_at` are also marked `ended`.
