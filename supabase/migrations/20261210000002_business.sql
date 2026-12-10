-- =====================================================================
-- Migration 0002: business domain
-- outlets, menu (+ price/cost history), payments, sales, adjustments,
-- expenses, suppliers, documents & AI extraction, promotions, reviews,
-- enquiries, content management, analytics, experiments, settings.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Outlets
-- ---------------------------------------------------------------------
create table app.outlets (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9-]{2,64}$'),
  name                text not null,
  coffeeshop_name     text,
  address_line        text,
  unit_no             text,
  postal_code         text check (postal_code is null or postal_code ~ '^[0-9]{6}$'),
  latitude            numeric(9,6) check (latitude is null or latitude between -90 and 90),
  longitude           numeric(9,6) check (longitude is null or longitude between -180 and 180),
  phone               text,
  opening_hours       jsonb not null default '[]'::jsonb,  -- [{day:0-6, open:"HH:MM", close:"HH:MM", closed:bool}]
  hours_note          text,
  google_maps_url     text,
  google_business_url text,
  google_place_id     text,
  status              text not null default 'pending_verification'
                      check (status in ('pending_verification','active','inactive','archived')),
  verified_at         timestamptz,
  verified_by         uuid references app.users(id),
  internal_notes      text,
  display_order       int not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- An outlet can only be shown publicly once its address is complete.
  constraint outlet_active_requires_address check (
    status <> 'active' or (address_line is not null and postal_code is not null)
  )
);
create trigger outlets_touch before update on app.outlets for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------
create table app.menu_categories (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,64}$'),
  name          text not null,
  name_zh       text,
  description   text,
  display_order int not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger menu_categories_touch before update on app.menu_categories for each row execute function app.touch_updated_at();

create table app.menu_items (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9-]{2,96}$'),
  category_id        uuid not null references app.menu_categories(id),
  name               text not null check (length(name) between 1 and 120),
  name_zh            text,
  description        text,
  price              numeric(10,2) check (price is null or price >= 0),
  promo_price        numeric(10,2) check (promo_price is null or promo_price >= 0),
  promo_starts_at    timestamptz,
  promo_ends_at      timestamptz,
  current_cost       numeric(10,2) check (current_cost is null or current_cost >= 0),
  cost_is_estimate   boolean not null default true,
  status             text not null default 'draft' check (status in ('draft','published','archived')),
  is_available       boolean not null default true,
  is_featured        boolean not null default false,
  tags               text[] not null default '{}',
  dietary_notes      text,
  display_order      int not null default 0,
  needs_verification boolean not null default true,
  source_note        text,
  created_by         uuid references app.users(id),
  updated_by         uuid references app.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint promo_price_below_price check (promo_price is null or (price is not null and promo_price < price)),
  constraint promo_window_valid check (promo_starts_at is null or promo_ends_at is null or promo_ends_at > promo_starts_at)
);
create index menu_items_category_idx on app.menu_items (category_id, display_order);
create index menu_items_status_idx on app.menu_items (status, is_featured);
create trigger menu_items_touch before update on app.menu_items for each row execute function app.touch_updated_at();

create table app.menu_item_images (
  id            uuid primary key default gen_random_uuid(),
  menu_item_id  uuid not null references app.menu_items(id) on delete cascade,
  storage_path  text not null,
  alt_text      text not null default '',
  is_cover      boolean not null default false,
  is_real_photo boolean not null default true,  -- false = illustration, never presented as product photo
  width         int,
  height        int,
  display_order int not null default 0,
  created_by    uuid references app.users(id),
  created_at    timestamptz not null default now()
);
create unique index menu_item_one_cover on app.menu_item_images (menu_item_id) where is_cover;

-- Historical price & cost records. Sales lines snapshot their own unit
-- price/cost, so changes here never alter past transactions.
create table app.menu_item_price_history (
  id             uuid primary key default gen_random_uuid(),
  menu_item_id   uuid not null references app.menu_items(id) on delete cascade,
  price          numeric(10,2),
  promo_price    numeric(10,2),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,
  changed_by     uuid references app.users(id),
  reason         text,
  created_at     timestamptz not null default now()
);
create index price_history_item_idx on app.menu_item_price_history (menu_item_id, effective_from desc);

create table app.menu_item_cost_history (
  id             uuid primary key default gen_random_uuid(),
  menu_item_id   uuid not null references app.menu_items(id) on delete cascade,
  unit_cost      numeric(10,2) not null check (unit_cost >= 0),
  is_estimate    boolean not null default true,
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,
  changed_by     uuid references app.users(id),
  source         text,
  created_at     timestamptz not null default now()
);
create index cost_history_item_idx on app.menu_item_cost_history (menu_item_id, effective_from desc);

-- Optional per-outlet availability (absent row = follows menu item).
create table app.outlet_menu_availability (
  outlet_id     uuid not null references app.outlets(id) on delete cascade,
  menu_item_id  uuid not null references app.menu_items(id) on delete cascade,
  is_available  boolean not null,
  updated_at    timestamptz not null default now(),
  primary key (outlet_id, menu_item_id)
);

-- ---------------------------------------------------------------------
-- Payments & sales
-- ---------------------------------------------------------------------
create table app.payment_methods (
  id            text primary key check (id ~ '^[a-z_]+$'),
  name          text not null,
  is_cash       boolean not null default false,
  is_active     boolean not null default true,
  display_order int not null default 0
);

create table app.sales_transactions (
  id                    uuid primary key default gen_random_uuid(),
  txn_no                text not null unique default app.next_ref('S', 'app.sales_no_seq'),
  outlet_id             uuid not null references app.outlets(id),
  occurred_at           timestamptz not null,
  payment_method_id     text references app.payment_methods(id),
  status                text not null default 'completed' check (status in ('completed','voided')),
  source                text not null default 'manual' check (source in ('manual','document','pos_import')),
  source_document_id    uuid,   -- FK added below (documents table)
  reference_no          text,
  notes                 text,
  subtotal              numeric(12,2) not null check (subtotal >= 0),
  discount_total        numeric(12,2) not null default 0 check (discount_total >= 0),
  tax_total             numeric(12,2) not null default 0 check (tax_total >= 0),
  total_amount          numeric(12,2) not null check (total_amount >= 0),
  total_cost            numeric(12,2),           -- sum of known line costs
  cost_complete         boolean not null default false,  -- false when any line cost is unknown
  corrected_from_id     uuid references app.sales_transactions(id),
  dedupe_hash           text,
  created_by            uuid references app.users(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  voided_at             timestamptz,
  voided_by             uuid references app.users(id),
  void_reason           text,
  constraint total_consistent check (total_amount = subtotal - discount_total),
  constraint void_fields check ((status = 'voided') = (voided_at is not null))
);
create index sales_occurred_idx on app.sales_transactions (occurred_at desc);
create index sales_outlet_idx on app.sales_transactions (outlet_id, occurred_at desc);
create index sales_status_idx on app.sales_transactions (status);
create index sales_dedupe_idx on app.sales_transactions (dedupe_hash) where dedupe_hash is not null;
create trigger sales_touch before update on app.sales_transactions for each row execute function app.touch_updated_at();

-- Financial fields are immutable after creation. Corrections are made by
-- voiding and re-issuing (corrected_from_id) or via financial_adjustments.
create or replace function app.protect_sales_financials() returns trigger
language plpgsql as $$
begin
  if new.outlet_id      is distinct from old.outlet_id
  or new.occurred_at    is distinct from old.occurred_at
  or new.subtotal       is distinct from old.subtotal
  or new.discount_total is distinct from old.discount_total
  or new.tax_total      is distinct from old.tax_total
  or new.total_amount   is distinct from old.total_amount
  or new.total_cost     is distinct from old.total_cost
  or new.cost_complete  is distinct from old.cost_complete
  or new.txn_no         is distinct from old.txn_no then
    raise exception 'financial fields of a sales transaction cannot be edited; void and re-issue instead'
      using errcode = 'check_violation';
  end if;
  if old.status = 'voided' and new.status <> 'voided' then
    raise exception 'a voided transaction cannot be reinstated' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger sales_protect before update on app.sales_transactions
  for each row execute function app.protect_sales_financials();

create table app.sales_transaction_items (
  id                 uuid primary key default gen_random_uuid(),
  transaction_id     uuid not null references app.sales_transactions(id) on delete restrict,
  menu_item_id       uuid references app.menu_items(id),
  item_name          text not null,            -- snapshot at time of sale
  quantity           numeric(10,2) not null check (quantity > 0),
  unit_price         numeric(10,2) not null check (unit_price >= 0),
  unit_cost          numeric(10,2) check (unit_cost is null or unit_cost >= 0),
  cost_source        text not null check (cost_source in ('menu_history','document','manual','unknown')),
  line_total         numeric(12,2) not null,
  line_cost          numeric(12,2),
  created_at         timestamptz not null default now(),
  constraint line_total_consistent check (line_total = round(quantity * unit_price, 2)),
  constraint line_cost_consistent check (
    (unit_cost is null and line_cost is null and cost_source = 'unknown')
    or (unit_cost is not null and line_cost = round(quantity * unit_cost, 2) and cost_source <> 'unknown'))
);
create index sales_items_txn_idx on app.sales_transaction_items (transaction_id);
create index sales_items_menu_idx on app.sales_transaction_items (menu_item_id);

-- Refunds, corrections and write-offs, recorded as separate signed rows so
-- original records are never silently overwritten.
create table app.financial_adjustments (
  id               uuid primary key default gen_random_uuid(),
  adj_no           text not null unique default app.next_ref('ADJ', 'app.adjustment_no_seq'),
  transaction_id   uuid references app.sales_transactions(id),
  outlet_id        uuid not null references app.outlets(id),
  kind             text not null check (kind in ('refund','correction','write_off')),
  revenue_amount   numeric(12,2) not null,           -- signed; refunds are negative
  cost_amount      numeric(12,2) not null default 0, -- signed adjustment to COGS
  payment_method_id text references app.payment_methods(id),
  reason           text not null check (length(reason) >= 3),
  occurred_at      timestamptz not null default now(),
  created_by       uuid references app.users(id),
  created_at       timestamptz not null default now()
);
create index adjustments_occurred_idx on app.financial_adjustments (occurred_at desc);

-- ---------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------
create table app.expense_categories (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,64}$'),
  name          text not null,
  -- direct_cost: ingredients/raw materials/packaging (see cogs_method setting)
  -- operating:   rent, utilities, wages, etc.
  -- capital:     equipment purchases (excluded from operating profit)
  kind          text not null check (kind in ('direct_cost','operating','capital')),
  is_system     boolean not null default false,
  is_active     boolean not null default true,
  display_order int not null default 0,
  created_at    timestamptz not null default now()
);

create table app.suppliers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  contact     text,
  phone       text,
  email       text,
  notes       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index suppliers_name_key on app.suppliers (lower(name));
create trigger suppliers_touch before update on app.suppliers for each row execute function app.touch_updated_at();

create table app.expenses (
  id                  uuid primary key default gen_random_uuid(),
  expense_no          text not null unique default app.next_ref('E', 'app.expense_no_seq'),
  outlet_id           uuid references app.outlets(id),
  category_id         uuid not null references app.expense_categories(id),
  supplier_id         uuid references app.suppliers(id),
  description         text not null check (length(description) between 2 and 300),
  amount              numeric(12,2) not null check (amount > 0),
  tax_amount          numeric(12,2) not null default 0 check (tax_amount >= 0),
  occurred_at         timestamptz not null,
  payment_method_id   text references app.payment_methods(id),
  receipt_document_id uuid,  -- FK added below
  reference_no        text,
  notes               text,
  status              text not null default 'recorded' check (status in ('recorded','voided')),
  source              text not null default 'manual' check (source in ('manual','document')),
  dedupe_hash         text,
  created_by          uuid references app.users(id),
  updated_by          uuid references app.users(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  voided_at           timestamptz,
  voided_by           uuid references app.users(id),
  void_reason         text
);
create index expenses_occurred_idx on app.expenses (occurred_at desc);
create index expenses_category_idx on app.expenses (category_id);
create index expenses_dedupe_idx on app.expenses (dedupe_hash) where dedupe_hash is not null;
create trigger expenses_touch before update on app.expenses for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------
-- Uploaded documents & AI extraction
-- ---------------------------------------------------------------------
create table app.documents (
  id                 uuid primary key default gen_random_uuid(),
  doc_no             text not null unique default app.next_ref('DOC', 'app.document_no_seq'),
  original_filename  text not null,
  mime_type          text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes         int not null check (size_bytes > 0),
  sha256             text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path       text not null,
  outlet_id          uuid references app.outlets(id),
  doc_type_hint      text check (doc_type_hint in ('sales_receipt','sales_report','supplier_invoice','expense_receipt','other')),
  status             text not null default 'uploaded'
                     check (status in ('uploaded','processing','needs_review','approved','rejected','failed')),
  error_message      text,
  uploaded_by        uuid references app.users(id),
  reviewed_by        uuid references app.users(id),
  reviewed_at        timestamptz,
  review_notes       text,
  retention_until    date,
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
-- Duplicate document detection: identical bytes cannot be uploaded twice.
create unique index documents_sha_key on app.documents (sha256) where deleted_at is null;
create index documents_status_idx on app.documents (status, created_at desc);
create trigger documents_touch before update on app.documents for each row execute function app.touch_updated_at();

alter table app.sales_transactions
  add constraint sales_source_document_fk foreign key (source_document_id) references app.documents(id);
alter table app.expenses
  add constraint expenses_receipt_document_fk foreign key (receipt_document_id) references app.documents(id);

create table app.document_extractions (
  id             uuid primary key default gen_random_uuid(),
  document_id    uuid not null references app.documents(id) on delete cascade,
  attempt_no     int not null,
  model          text not null,
  status         text not null check (status in ('succeeded','failed','refused')),
  result         jsonb,                 -- validated extraction (schema in src/lib/ai/schema.ts)
  warnings       jsonb not null default '[]'::jsonb,
  overall_confidence numeric(4,3) check (overall_confidence is null or overall_confidence between 0 and 1),
  input_tokens   int,
  output_tokens  int,
  duration_ms    int,
  error_message  text,
  created_by     uuid references app.users(id),
  created_at     timestamptz not null default now(),
  unique (document_id, attempt_no)
);

-- ---------------------------------------------------------------------
-- Promotions & vouchers
-- ---------------------------------------------------------------------
create table app.promotions (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null,
  internal_description   text,
  public_description     text,
  code                   text not null check (code ~ '^[A-Z0-9]{4,24}$'),
  promotion_type         text not null check (promotion_type in
                           ('percentage','fixed_amount','free_item','min_spend','outlet_specific','item_specific','limited_time')),
  discount_type          text not null check (discount_type in ('percentage','fixed_amount','free_item')),
  discount_value         numeric(10,2) check (discount_value is null or discount_value > 0),
  free_item_id           uuid references app.menu_items(id),
  min_spend              numeric(10,2) check (min_spend is null or min_spend >= 0),
  max_discount           numeric(10,2) check (max_discount is null or max_discount > 0),
  starts_at              timestamptz not null,
  ends_at                timestamptz not null,
  all_outlets            boolean not null default true,
  all_items              boolean not null default true,
  total_redemption_limit int check (total_redemption_limit is null or total_redemption_limit > 0),
  per_customer_limit     int check (per_customer_limit is null or per_customer_limit > 0),
  first_time_only        boolean not null default false,
  stackable              boolean not null default false,
  status                 text not null default 'draft' check (status in ('draft','active','paused','ended','archived')),
  is_public              boolean not null default true,
  terms                  text,
  created_by             uuid references app.users(id),
  updated_by             uuid references app.users(id),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint promo_window check (ends_at > starts_at),
  constraint percentage_range check (discount_type <> 'percentage' or (discount_value is not null and discount_value <= 100)),
  constraint fixed_has_value check (discount_type <> 'fixed_amount' or discount_value is not null),
  constraint free_item_has_item check (discount_type <> 'free_item' or free_item_id is not null)
);
create unique index promotions_code_key on app.promotions (code);
create index promotions_status_idx on app.promotions (status, starts_at, ends_at);
create trigger promotions_touch before update on app.promotions for each row execute function app.touch_updated_at();

create table app.promotion_outlets (
  promotion_id uuid not null references app.promotions(id) on delete cascade,
  outlet_id    uuid not null references app.outlets(id) on delete cascade,
  primary key (promotion_id, outlet_id)
);
create table app.promotion_categories (
  promotion_id uuid not null references app.promotions(id) on delete cascade,
  category_id  uuid not null references app.menu_categories(id) on delete cascade,
  primary key (promotion_id, category_id)
);
create table app.promotion_items (
  promotion_id uuid not null references app.promotions(id) on delete cascade,
  menu_item_id uuid not null references app.menu_items(id) on delete cascade,
  primary key (promotion_id, menu_item_id)
);

create table app.promotion_redemptions (
  id                 uuid primary key default gen_random_uuid(),
  redemption_ref     text not null unique default app.next_ref('R', 'app.redemption_no_seq'),
  promotion_id       uuid not null references app.promotions(id),
  outlet_id          uuid not null references app.outlets(id),
  customer_ref_hash  text,          -- HMAC of a customer identifier (e.g. phone), never the raw value
  order_amount       numeric(10,2) not null check (order_amount >= 0),
  discount_amount    numeric(10,2) not null check (discount_amount >= 0),
  status             text not null default 'confirmed' check (status in ('confirmed','reversed')),
  transaction_id     uuid references app.sales_transactions(id),
  redeemed_by        uuid not null references app.users(id),
  redeemed_at        timestamptz not null default now(),
  reversed_by        uuid references app.users(id),
  reversed_at        timestamptz,
  reverse_reason     text
);
create index redemptions_promo_idx on app.promotion_redemptions (promotion_id, status);
create index redemptions_customer_idx on app.promotion_redemptions (promotion_id, customer_ref_hash) where customer_ref_hash is not null;

-- ---------------------------------------------------------------------
-- Reviews / testimonials (manual, source-attributed) & enquiries
-- ---------------------------------------------------------------------
create table app.reviews (
  id                 uuid primary key default gen_random_uuid(),
  outlet_id          uuid references app.outlets(id),
  source             text not null check (source in ('google','facebook','instagram','direct_testimonial')),
  reviewer_name      text,
  show_reviewer_name boolean not null default false,
  rating             smallint check (rating is null or rating between 1 and 5),
  content            text not null check (length(content) between 1 and 4000),
  review_date        date,
  source_url         text,
  permission_note    text,           -- how permission to republish was obtained
  is_verified        boolean not null default false,
  verified_by        uuid references app.users(id),
  is_published       boolean not null default false,
  created_by         uuid references app.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint published_requires_verified check (not is_published or is_verified)
);
create trigger reviews_touch before update on app.reviews for each row execute function app.touch_updated_at();

create table app.customer_enquiries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text not null,
  phone       text,
  outlet_id   uuid references app.outlets(id),
  topic       text not null check (topic in ('general','feedback','catering','allergen','media','other')),
  message     text not null,
  consent_at  timestamptz not null,
  status      text not null default 'new' check (status in ('new','in_progress','closed','spam')),
  ip_hash     text,
  handled_by  uuid references app.users(id),
  handled_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index enquiries_status_idx on app.customer_enquiries (status, created_at desc);

-- ---------------------------------------------------------------------
-- Content management
-- ---------------------------------------------------------------------
create table app.site_settings (
  key         text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  value       jsonb not null,
  is_public   boolean not null default false,
  is_verified boolean not null default false,
  description text,
  updated_by  uuid references app.users(id),
  updated_at  timestamptz not null default now()
);

create table app.content_entries (
  key                  text primary key check (key ~ '^[a-z_]+(\.[a-z_]+)*$'),
  draft                jsonb,
  draft_updated_by     uuid references app.users(id),
  draft_updated_at     timestamptz,
  published_version    int
);

create table app.content_versions (
  id           uuid primary key default gen_random_uuid(),
  entry_key    text not null references app.content_entries(key) on delete cascade,
  version_no   int not null,
  data         jsonb not null,
  published_by uuid references app.users(id),
  published_at timestamptz not null default now(),
  note         text,
  unique (entry_key, version_no)
);

create table app.timeline_entries (
  id            uuid primary key default gen_random_uuid(),
  year          int not null check (year between 1900 and 2200),
  date_label    text,
  title         text not null,
  body          text not null,
  source_label  text,
  source_url    text,
  is_verified   boolean not null default false,
  is_published  boolean not null default false,
  display_order int not null default 0,
  updated_by    uuid references app.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger timeline_touch before update on app.timeline_entries for each row execute function app.touch_updated_at();

create table app.media_features (
  id            uuid primary key default gen_random_uuid(),
  publication   text not null,
  title         text not null,
  url           text not null,
  year          int,
  summary       text,
  is_published  boolean not null default true,
  display_order int not null default 0,
  created_at    timestamptz not null default now()
);

create table app.social_posts (
  id            uuid primary key default gen_random_uuid(),
  platform      text not null check (platform in ('instagram','facebook')),
  post_url      text not null,
  image_path    text,
  caption       text,
  is_published  boolean not null default false,
  display_order int not null default 0,
  created_by    uuid references app.users(id),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Customer engagement analytics (anonymous, consent-based)
-- ---------------------------------------------------------------------
create table app.experiments (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key ~ '^[a-z0-9_-]{2,64}$'),
  name        text not null,
  description text,
  surface     text not null check (surface in ('hero_cta','featured_items','promo_banner','menu_layout','featured_category')),
  variants    jsonb not null,   -- [{key:"a", weight:50, config:{...}}]
  status      text not null default 'draft' check (status in ('draft','running','paused','completed')),
  starts_at   timestamptz,
  ends_at     timestamptz,
  created_by  uuid references app.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger experiments_touch before update on app.experiments for each row execute function app.touch_updated_at();

create table app.analytics_events (
  id             bigint generated always as identity primary key,
  event_type     text not null check (event_type in (
                   'page_view','menu_impression','item_view','item_click','category_select','menu_search',
                   'featured_click','promotion_view','promotion_click','promotion_code_copy','outlet_select',
                   'directions_click','call_click','contact_click','social_click','enquiry_submit',
                   'experiment_impression','experiment_click')),
  visitor_id     text check (visitor_id is null or visitor_id ~ '^[A-Za-z0-9_-]{8,40}$'),  -- random, per-browser-session
  path           text,
  menu_item_id   uuid references app.menu_items(id) on delete set null,
  category_id    uuid references app.menu_categories(id) on delete set null,
  outlet_id      uuid references app.outlets(id) on delete set null,
  promotion_id   uuid references app.promotions(id) on delete set null,
  experiment_id  uuid references app.experiments(id) on delete set null,
  variant        text,
  search_term    text check (search_term is null or length(search_term) <= 80),
  referrer_host  text,
  device         text check (device is null or device in ('mobile','tablet','desktop')),
  created_at     timestamptz not null default now()
);
create index analytics_type_time_idx on app.analytics_events (event_type, created_at desc);
create index analytics_item_idx on app.analytics_events (menu_item_id, event_type) where menu_item_id is not null;
create index analytics_time_idx on app.analytics_events (created_at desc);
