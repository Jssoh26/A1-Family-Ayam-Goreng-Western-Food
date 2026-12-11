-- Google reviews (Places API) and Instagram (Instagram API with Instagram Login).
--
-- Google review TEXT IS NOT STORED here: reviews are fetched server-side from
-- the Places API and only cached briefly in the app. The database keeps the
-- admin's moderation choices (hide / feature), keyed by Google's review
-- resource name, plus sync status for the admin screen.
--
-- Instagram: the business's OWN posts, fetched with the official API using an
-- access token the owner generates. Tokens are stored encrypted (AES-GCM with
-- APP_ENCRYPTION_KEY) and never sent to the browser.

create table app.integration_status (
  key             text primary key check (key ~ '^[a-z_]+(:[a-z0-9_-]+)?$'),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error      text,
  detail          jsonb not null default '{}'::jsonb
);

create table app.google_review_moderation (
  review_name text primary key check (review_name ~ '^places/[^/]+/reviews/[^/]+$'),
  outlet_id   uuid references app.outlets(id) on delete cascade,
  is_hidden   boolean not null default false,
  is_featured boolean not null default false,
  updated_by  uuid references app.users(id),
  updated_at  timestamptz not null default now()
);

create table app.instagram_accounts (
  id                 uuid primary key default gen_random_uuid(),
  username           text not null unique check (username ~ '^[a-z0-9._]{1,30}$'),
  ig_user_id         text,
  token_ciphertext   text,
  token_expires_at   timestamptz,
  token_refreshed_at timestamptz,
  is_active          boolean not null default true,
  last_sync_at       timestamptz,
  last_success_at    timestamptz,
  last_error         text,
  last_error_code    text,
  display_order      int not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger instagram_accounts_touch before update on app.instagram_accounts for each row execute function app.touch_updated_at();

create table app.instagram_posts (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid not null references app.instagram_accounts(id) on delete cascade,
  ig_media_id    text not null unique,
  permalink      text not null check (permalink ~ '^https://www\.instagram\.com/'),
  shortcode      text,
  media_type     text not null check (media_type in ('IMAGE', 'VIDEO', 'CAROUSEL_ALBUM')),
  caption        text,
  posted_at      timestamptz not null,
  image_path     text check (image_path is null or image_path ~ '^public/instagram/[a-z0-9_-]+\.(jpg|png|webp)$'),
  like_count     int check (like_count is null or like_count >= 0),
  comments_count int check (comments_count is null or comments_count >= 0),
  metrics_at     timestamptz,
  is_hidden      boolean not null default false,
  is_featured    boolean not null default false,
  priority       int not null default 0 check (priority between 0 and 100),
  removed_at     timestamptz,           -- no longer returned by Instagram (deleted or archived)
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);
create index instagram_posts_account_time on app.instagram_posts (account_id, posted_at desc);

do $$
declare t text;
begin
  foreach t in array array['integration_status', 'google_review_moderation', 'instagram_accounts', 'instagram_posts'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public', t);
    execute format('create policy %I on app.%I for all to a1_app using (true) with check (true)', 'a1_app_all_' || t, t);
    execute format('grant select, insert, update, delete on app.%I to a1_app', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on app.%I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on app.%I from authenticated', t); end if;
  end loop;
end $$;

-- The two accounts named by the owner (Dec 2026 brief). No tokens yet.
insert into app.instagram_accounts (username, display_order) values ('a1familybistro', 1), ('a1_family_ayam_goreng', 2)
on conflict (username) do nothing;

-- Posts to feature when they are synced (by shortcode from the post URL).
insert into app.site_settings (key, value, is_public, is_verified, description) values
  ('instagram.featured_shortcodes', '["C16Lj-AhIlm"]', false, true, 'Instagram posts to feature once synced (from instagram.com/p/<shortcode>/)')
on conflict (key) do nothing;
