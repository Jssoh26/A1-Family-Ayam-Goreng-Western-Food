-- Menu import from Google menu screenshots (AI-read, human-approved) and
-- outlet-specific prices.
--
-- Nothing here touches recorded sales: sales lines keep their own price
-- snapshots. Price changes close the previous history row and add a new one.

-- Outlet-specific price. NULL means "use the item's standard price".
alter table app.outlet_menu_availability
  add column price numeric(10,2) check (price is null or price >= 0),
  add column updated_by uuid references app.users(id);

create table app.outlet_menu_price_history (
  id               uuid primary key default gen_random_uuid(),
  outlet_id        uuid not null references app.outlets(id) on delete cascade,
  menu_item_id     uuid not null references app.menu_items(id) on delete cascade,
  price            numeric(10,2) check (price is null or price >= 0), -- null: back to the standard price
  effective_from   timestamptz not null default now(),
  effective_to     timestamptz,
  changed_by       uuid references app.users(id),
  reason           text,
  source_import_id uuid,
  created_at       timestamptz not null default now()
);
create index outlet_price_history_idx on app.outlet_menu_price_history (outlet_id, menu_item_id, effective_from desc);

create table app.menu_imports (
  id                 uuid primary key default gen_random_uuid(),
  outlet_id          uuid not null references app.outlets(id),
  storage_path       text not null check (storage_path ~ '^private/menu-imports/'),
  mime_type          text not null check (mime_type in ('image/jpeg', 'image/png', 'application/pdf')),
  sha256             text not null,
  original_filename  text,
  status             text not null default 'uploaded' check (status in ('uploaded', 'processing', 'needs_review', 'applied', 'rejected', 'failed')),
  model              text,
  overall_confidence numeric(4,3) check (overall_confidence is null or overall_confidence between 0 and 1),
  issues             jsonb not null default '[]',
  error_message      text,
  input_tokens       int,
  output_tokens      int,
  created_by         uuid not null references app.users(id),
  created_at         timestamptz not null default now(),
  reviewed_by        uuid references app.users(id),
  reviewed_at        timestamptz,
  review_note        text check (review_note is null or length(review_note) <= 500),
  applied_summary    jsonb,
  updated_at         timestamptz not null default now()
);
create trigger menu_imports_touch before update on app.menu_imports for each row execute function app.touch_updated_at();
create index menu_imports_outlet_idx on app.menu_imports (outlet_id, created_at desc);

-- One row per difference found: new item, changed price, unchanged, or no longer listed.
create table app.menu_import_lines (
  id                   uuid primary key default gen_random_uuid(),
  import_id            uuid not null references app.menu_imports(id) on delete cascade,
  line_no              int not null,
  kind                 text not null check (kind in ('new', 'updated', 'unchanged', 'removed')),
  extracted_name       text check (extracted_name is null or length(extracted_name) <= 200),
  extracted_category   text,
  extracted_price      numeric(10,2) check (extracted_price is null or extracted_price >= 0),
  extracted_description text,
  confidence           numeric(4,3) check (confidence is null or confidence between 0 and 1),
  menu_item_id         uuid references app.menu_items(id) on delete set null,
  current_price        numeric(10,2), -- the outlet's effective price when the screenshot was read
  decision             text not null default 'pending' check (decision in ('pending', 'accept', 'reject')),
  final_name           text,
  final_price          numeric(10,2) check (final_price is null or final_price >= 0),
  final_category_id    uuid references app.menu_categories(id),
  unique (import_id, line_no)
);

do $$
declare t text;
begin
  foreach t in array array['outlet_menu_price_history', 'menu_imports', 'menu_import_lines'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public', t);
    execute format('create policy %I on app.%I for all to a1_app using (true) with check (true)', 'a1_app_all_' || t, t);
    execute format('grant select, insert, update, delete on app.%I to a1_app', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on app.%I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on app.%I from authenticated', t); end if;
  end loop;
end $$;

-- Price history is append-only apart from closing a row (effective_to).
revoke delete on app.outlet_menu_price_history from a1_app;
