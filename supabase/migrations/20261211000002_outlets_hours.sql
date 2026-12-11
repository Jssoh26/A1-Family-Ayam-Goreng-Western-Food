-- Outlets: verified details from the owner (Dec 2026 brief), public notices,
-- temporary closures, per-date hour exceptions (public holidays, special
-- occasions) and an optional official Google Maps embed link.
--
-- Opening hours may now run past midnight: a closing time earlier than the
-- opening time (e.g. 10:00 → 00:30) means "closes the next day".

alter table app.outlets
  add column public_notice      text check (public_notice is null or length(public_notice) <= 300),
  add column temporarily_closed boolean not null default false,
  add column closed_until       date,
  add column map_embed_url      text check (map_embed_url is null or map_embed_url ~ '^https://www\.google\.com/maps/embed\?pb=[A-Za-z0-9!._%~:+*,=&-]+$');

create table app.outlet_hour_exceptions (
  id          uuid primary key default gen_random_uuid(),
  outlet_id   uuid not null references app.outlets(id) on delete cascade,
  on_date     date not null,
  is_closed   boolean not null default true,
  open_time   text check (open_time is null or open_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  close_time  text check (close_time is null or close_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note        text check (note is null or length(note) <= 160),
  created_by  uuid references app.users(id),
  created_at  timestamptz not null default now(),
  unique (outlet_id, on_date),
  constraint hour_exception_times check (is_closed or (open_time is not null and close_time is not null and open_time <> close_time))
);
create index outlet_hour_exceptions_date on app.outlet_hour_exceptions (on_date);

alter table app.outlet_hour_exceptions enable row level security;
revoke all on app.outlet_hour_exceptions from public;
create policy a1_app_all_outlet_hour_exceptions on app.outlet_hour_exceptions for all to a1_app using (true) with check (true);
grant select, insert, update, delete on app.outlet_hour_exceptions to a1_app;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on app.outlet_hour_exceptions from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on app.outlet_hour_exceptions from authenticated'; end if;
end $$;

-- Wording supplied by the owner; editable in Settings.
insert into app.site_settings (key, value, is_public, is_verified, description) values
  ('outlets.hours_disclaimer',
   '"Opening hours may vary on public holidays and special occasions. Please check with the outlet before visiting."',
   true, true, 'Shown under opening hours on the website')
on conflict (key) do nothing;

-- Tampines Street 43: address, postal code and hours confirmed by the owner.
update app.outlets
   set address_line = 'Blk 477 Tampines Street 43', unit_no = '#01-192', postal_code = '520477',
       opening_hours = '[{"day":0,"open":"10:00","close":"00:30","closed":false},{"day":1,"open":"10:00","close":"00:30","closed":false},
                         {"day":2,"open":"10:00","close":"00:30","closed":false},{"day":3,"open":"10:00","close":"00:30","closed":false},
                         {"day":4,"open":"10:00","close":"00:30","closed":false},{"day":5,"open":"10:00","close":"00:30","closed":false},
                         {"day":6,"open":"10:00","close":"00:30","closed":false}]'::jsonb,
       status = 'active', verified_at = now(), display_order = 1,
       internal_notes = 'Address, postal code and daily hours (10:00 AM – 12:30 AM) confirmed by the owner, Dec 2026. Still to add: phone, coordinates, Google links.'
 where slug = 'tampines-st-43';

-- Ubi Avenue 1: new outlet confirmed by the owner.
insert into app.outlets (slug, name, address_line, unit_no, postal_code, opening_hours, status, verified_at, internal_notes, display_order) values
  ('ubi-ave-1', 'Ubi Avenue 1', '325 Ubi Ave 1', '#01-705', '400325',
   '[{"day":0,"open":"11:00","close":"22:00","closed":false},{"day":1,"open":"11:00","close":"22:00","closed":false},
     {"day":2,"open":"11:00","close":"22:00","closed":false},{"day":3,"open":"11:00","close":"22:00","closed":false},
     {"day":4,"open":"11:00","close":"22:00","closed":false},{"day":5,"open":"11:00","close":"22:00","closed":false},
     {"day":6,"open":"11:00","close":"22:00","closed":false}]'::jsonb,
   'active', now(),
   'Address, postal code and daily hours (11:00 AM – 10:00 PM) confirmed by the owner, Dec 2026. Still to add: phone, coordinates, Google links.', 2)
on conflict (slug) do nothing;
