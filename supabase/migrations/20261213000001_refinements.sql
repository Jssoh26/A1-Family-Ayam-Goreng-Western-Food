-- Design refinements: Instagram video playback, outlet map and live status,
-- and translations of website content.

-- ---------------------------------------------------------------------
-- Instagram: playable video links and Reels
-- ---------------------------------------------------------------------
-- video_url is Instagram's signed CDN link for a video (it expires; each sync
-- refreshes it). product_type is FEED, REELS, ... as reported by Instagram.
alter table app.instagram_posts
  add column video_url    text check (video_url is null or video_url ~ '^https://'),
  add column video_url_at timestamptz,
  add column product_type text check (product_type is null or product_type ~ '^[A-Z_]{2,20}$');

-- ---------------------------------------------------------------------
-- Public holidays (Singapore), entered by staff from the official MOM list.
-- On a listed holiday, an outlet without its own hours for that date shows
-- "Hours may differ" instead of a confident open/closed status.
-- ---------------------------------------------------------------------
create table app.public_holidays (
  on_date    date primary key,
  name       text not null check (length(name) between 2 and 80),
  created_by uuid references app.users(id),
  created_at timestamptz not null default now()
);
alter table app.public_holidays enable row level security;
revoke all on app.public_holidays from public;
create policy a1_app_all_public_holidays on app.public_holidays for all to a1_app using (true) with check (true);
grant select, insert, update, delete on app.public_holidays to a1_app;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on app.public_holidays from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on app.public_holidays from authenticated'; end if;
end $$;

-- ---------------------------------------------------------------------
-- Outlet map pins. Building positions for the two confirmed addresses, matched
-- on block number and postal code in OpenStreetMap (Dec 2026). Only filled in
-- where staff haven't entered coordinates; editable on the outlet page.
-- ---------------------------------------------------------------------
update app.outlets set latitude = 1.360923, longitude = 103.952420
 where slug = 'tampines-st-43' and postal_code = '520477' and latitude is null and longitude is null;
update app.outlets set latitude = 1.327641, longitude = 103.903898
 where slug = 'ubi-ave-1' and postal_code = '400325' and latitude is null and longitude is null;

-- ---------------------------------------------------------------------
-- GrabFood. The link and listing name were supplied by the owner (Dec 2026);
-- both are editable in Admin → Settings. Taps are counted as `order_click`.
-- ---------------------------------------------------------------------
insert into app.site_settings (key, value, is_public, is_verified, description) values
  ('ordering.grabfood_url',     '"https://app.grab.com/s/zwXeMIJS"', true, true, 'GrabFood listing link (supplied by owner)'),
  ('ordering.grabfood_listing', '"Tampines Street 43"',              true, true, 'Which outlet the GrabFood listing is for, as named on GrabFood')
on conflict (key) do nothing;

alter table app.analytics_events drop constraint analytics_events_event_type_check;
alter table app.analytics_events add constraint analytics_events_event_type_check check (event_type in (
  'page_view','menu_impression','item_view','item_click','category_select','menu_search',
  'featured_click','promotion_view','promotion_click','promotion_code_copy','outlet_select',
  'directions_click','call_click','contact_click','social_click','enquiry_submit',
  'experiment_impression','experiment_click','order_click'));

-- ---------------------------------------------------------------------
-- Website translations (Chinese, Malay, Tamil) of admin-edited text: homepage
-- hero, brand line, story, announcement, notices, menu categories and item
-- descriptions, journey entries and promotions. English stays in the source
-- tables; a translation is shown on the website only once someone publishes
-- it, and English is shown until then.
--   draft_value / published_value: a string, or an array of strings for
--     multi-paragraph fields (jsonb).
--   source_hash: hash of the English text the published translation was made
--     from; when the English changes, the admin page flags it "English changed".
--   draft_is_ai: the draft was suggested by AI and has not been edited since,
--     so publishing it needs an explicit "checked by a fluent speaker" tick.
-- ---------------------------------------------------------------------
create table app.translations (
  id               uuid primary key default gen_random_uuid(),
  resource_type    text not null check (resource_type in ('content','menu_category','menu_item','timeline_entry','promotion')),
  resource_id      text not null check (length(resource_id) between 1 and 80),
  field            text not null check (field ~ '^[a-zA-Z_]{1,40}$'),
  locale           text not null check (locale in ('zh','ms','ta')),
  draft_value      jsonb check (draft_value is null or jsonb_typeof(draft_value) in ('string','array')),
  draft_is_ai      boolean not null default false,
  draft_updated_by uuid references app.users(id),
  draft_updated_at timestamptz,
  published_value  jsonb check (published_value is null or jsonb_typeof(published_value) in ('string','array')),
  source_hash      text,
  published_by     uuid references app.users(id),
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  unique (resource_type, resource_id, field, locale)
);
create index translations_lookup_idx on app.translations (resource_type, locale) where published_value is not null;
alter table app.translations enable row level security;
revoke all on app.translations from public;
create policy a1_app_all_translations on app.translations for all to a1_app using (true) with check (true);
grant select, insert, update, delete on app.translations to a1_app;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on app.translations from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on app.translations from authenticated'; end if;
end $$;
