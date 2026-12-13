-- Dish popularity (Dec 2026).
--
-- 1. Categories say what kind of food they hold ("course"), so main dishes and
--    side dishes are ranked separately, and whether the public menu lists the
--    category's most-opened dishes first ("rank_by_popularity").
-- 2. app.menu_item_opens: one row per qualifying "dish opened" interaction
--    (a visitor who accepted analytics opened a dish's page). The website
--    server writes these after validation and de-duplication; the browser can
--    never send a count. Popularity rankings are always computed from these
--    rows, so they can be reproduced at any time.
--
-- History survives dish changes: each row keeps the dish's name, slug and
-- category as they were when it was opened. If a dish row is ever deleted the
-- link becomes NULL but the named record stays.
--
-- Schema only, additive (new columns with defaults, one new table), so the
-- current website keeps working with it. Run it BEFORE deploying the website
-- update: the new Admin > Menu page reads these columns and table.
-- (The public pages cope without it and show staff picks.)

alter table app.menu_categories
  add column course text not null default 'main' check (course in ('main', 'side', 'drink')),
  add column rank_by_popularity boolean not null default false;

update app.menu_categories set course = 'side', rank_by_popularity = true where slug = 'sides';
update app.menu_categories set course = 'drink' where slug = 'beverages';

create table app.menu_item_opens (
  id            bigint generated always as identity primary key,
  -- Random id the browser makes once per page view; a retried or repeated
  -- delivery of the same event is ignored.
  event_key     uuid not null unique,
  menu_item_id  uuid references app.menu_items(id) on delete set null,
  item_slug     text not null,
  item_name     text not null,
  category_id   uuid references app.menu_categories(id) on delete set null,
  category_name text,
  course        text check (course is null or course in ('main', 'side', 'drink')),
  -- Keyed hash of the random per-tab visit id. Lets us count distinct visits
  -- without storing the id itself. Cleared after 25 months (counts are kept).
  visitor_hash  text check (visitor_hash is null or visitor_hash ~ '^[0-9a-f]{32}$'),
  device        text check (device is null or device in ('mobile', 'tablet', 'desktop')),
  opened_at     timestamptz not null default now()
);
create index menu_item_opens_time_idx on app.menu_item_opens (opened_at desc);
create index menu_item_opens_item_time_idx on app.menu_item_opens (menu_item_id, opened_at desc);
create index menu_item_opens_dedupe_idx on app.menu_item_opens (visitor_hash, menu_item_id, opened_at desc) where visitor_hash is not null;

alter table app.menu_item_opens enable row level security;
revoke all on app.menu_item_opens from public;
create policy a1_app_all_menu_item_opens on app.menu_item_opens for all to a1_app using (true) with check (true);
-- Append-only for the app: no edits or deletes of recorded interactions. The
-- only change allowed is clearing visitor_hash (privacy retention).
grant select, insert on app.menu_item_opens to a1_app;
grant update (visitor_hash) on app.menu_item_opens to a1_app;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on app.menu_item_opens from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on app.menu_item_opens from authenticated';
  end if;
end $$;
