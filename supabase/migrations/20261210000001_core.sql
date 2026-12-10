-- =====================================================================
-- A1 Family Ayam Goreng & Western Food — core schema
-- Migration 0001: schema, helper functions, identity & access, audit log
--
-- All application tables live in the `app` schema. The Supabase Data API
-- (PostgREST) only exposes `public` by default, so browser keys (anon /
-- authenticated) cannot reach these tables at all. RLS is additionally
-- enabled on every table in migration 0003 (defence in depth).
-- Money: numeric(12,2) — never floating point.
-- Time: timestamptz (UTC storage); business dates are derived with
--       `at time zone 'Asia/Singapore'`.
-- =====================================================================

create schema if not exists app;

-- ---------------------------------------------------------------------
-- Least-privilege application role. The Next.js server connects as this
-- role (see docs/DEPLOYMENT.md). It is created NOLOGIN here; a password
-- is set out-of-band so no secret is ever committed to a migration.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'a1_app') then
    create role a1_app nologin noinherit nocreatedb nocreaterole;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Human-readable, unique reference numbers, e.g. S-261210-000042
create sequence if not exists app.sales_no_seq;
create sequence if not exists app.expense_no_seq;
create sequence if not exists app.document_no_seq;
create sequence if not exists app.adjustment_no_seq;
create sequence if not exists app.redemption_no_seq;

create or replace function app.next_ref(prefix text, seq regclass) returns text
language sql volatile as $$
  select prefix || '-' || to_char(now() at time zone 'Asia/Singapore', 'YYMMDD')
         || '-' || lpad(nextval(seq)::text, 6, '0');
$$;

-- ---------------------------------------------------------------------
-- Roles & permissions (RBAC). The database is the source of truth.
-- ---------------------------------------------------------------------
create table app.roles (
  id          text primary key check (id ~ '^[a-z_]+$'),
  name        text not null,
  description text not null default '',
  rank        int  not null default 0   -- higher = more privileged
);

create table app.permissions (
  id          text primary key check (id ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null
);

create table app.role_permissions (
  role_id       text not null references app.roles(id) on delete cascade,
  permission_id text not null references app.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
create table app.users (
  id                    uuid primary key default gen_random_uuid(),
  email                 text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  username              text check (username is null or username ~ '^[a-z0-9_.-]{3,32}$'),
  full_name             text not null check (length(full_name) between 1 and 120),
  password_hash         text not null,
  role_id               text not null references app.roles(id),
  status                text not null default 'active' check (status in ('pending','active','disabled')),
  email_verified_at     timestamptz,
  must_change_password  boolean not null default false,
  password_changed_at   timestamptz not null default now(),
  mfa_enabled           boolean not null default false,
  mfa_secret_enc        text,                       -- AES-256-GCM encrypted TOTP secret
  mfa_recovery_hashes   jsonb not null default '[]'::jsonb, -- sha256 hashes of one-time codes
  mfa_last_used_step    bigint,                     -- prevents TOTP code replay
  failed_login_count    int not null default 0,
  locked_until          timestamptz,
  last_login_at         timestamptz,
  created_by            uuid references app.users(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index users_email_key on app.users (email);
create unique index users_username_key on app.users (username) where username is not null;
create trigger users_touch before update on app.users for each row execute function app.touch_updated_at();

-- Server-side sessions. Only a SHA-256 hash of the cookie token is stored.
create table app.user_sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references app.users(id) on delete cascade,
  token_hash     text not null unique,
  mfa_verified   boolean not null default false,
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  idle_expires_at timestamptz not null,
  expires_at     timestamptz not null,
  revoked_at     timestamptz,
  revoke_reason  text,
  ip             text,
  user_agent     text
);
create index user_sessions_user_idx on app.user_sessions (user_id) where revoked_at is null;

-- One-time tokens: invitations, password resets, email verification.
create table app.auth_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references app.users(id) on delete cascade,
  purpose     text not null check (purpose in ('invite','password_reset','email_verify')),
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_by  uuid references app.users(id),
  created_at  timestamptz not null default now()
);
create index auth_tokens_user_idx on app.auth_tokens (user_id, purpose);

-- Every login attempt (success and failure) for throttling and the
-- security overview. Never stores passwords.
create table app.login_attempts (
  id          bigint generated always as identity primary key,
  email       text not null,
  user_id     uuid references app.users(id) on delete set null,
  ip          text,
  success     boolean not null,
  reason      text not null,
  created_at  timestamptz not null default now()
);
create index login_attempts_email_idx on app.login_attempts (email, created_at desc);
create index login_attempts_ip_idx on app.login_attempts (ip, created_at desc);
create index login_attempts_created_idx on app.login_attempts (created_at desc);

-- Generic fixed-window rate limiter (works across serverless instances).
create table app.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        int not null default 0,
  primary key (key, window_start)
);

create or replace function app.rate_limit_hit(p_key text, p_window_seconds int, p_limit int)
returns boolean language plpgsql as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  c int;
begin
  insert into app.rate_limits (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = app.rate_limits.count + 1
  returning count into c;
  return c <= p_limit;  -- true = allowed
end $$;

-- ---------------------------------------------------------------------
-- Audit log (append-only)
-- ---------------------------------------------------------------------
create table app.audit_logs (
  id             uuid primary key default gen_random_uuid(),
  occurred_at    timestamptz not null default now(),
  actor_user_id  uuid references app.users(id) on delete set null,
  actor_label    text,             -- email snapshot, or 'system' / 'anonymous'
  action         text not null,    -- e.g. auth.login, menu.price_change
  resource_type  text,
  resource_id    text,
  outcome        text not null check (outcome in ('success','failure','denied')),
  ip             text,
  user_agent     text,
  metadata       jsonb not null default '{}'::jsonb
);
create index audit_logs_time_idx on app.audit_logs (occurred_at desc);
create index audit_logs_actor_idx on app.audit_logs (actor_user_id, occurred_at desc);
create index audit_logs_action_idx on app.audit_logs (action, occurred_at desc);

create or replace function app.audit_logs_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_logs is append-only' using errcode = 'insufficient_privilege';
end $$;

create trigger audit_logs_no_update before update or delete on app.audit_logs
  for each row execute function app.audit_logs_immutable();
create trigger audit_logs_no_truncate before truncate on app.audit_logs
  for each statement execute function app.audit_logs_immutable();
