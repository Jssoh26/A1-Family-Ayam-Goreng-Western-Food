-- =====================================================================
-- Migration 0003: database-level access control
--
-- Model:
--   * Browsers never talk to the database. Supabase `anon` and
--     `authenticated` roles get NO privileges on the `app` schema.
--   * The Next.js server connects as `a1_app` (least privilege). It has
--     DML only — no DDL, no TRUNCATE, no ownership.
--   * RLS is enabled on every table. Policies admit only `a1_app`; every
--     other non-owner role is denied by default.
--   * Append-only tables (audit log, history, sale lines, attempts) have
--     UPDATE/DELETE withheld from `a1_app` entirely.
--   * Application-level RBAC (admin/staff/user) is enforced in the server
--     (src/lib/auth/guard.ts) before any query is issued.
-- =====================================================================

revoke all on schema app from public;
grant usage on schema app to a1_app;

do $$
declare r record;
begin
  -- Supabase API roles: explicitly no access (no-op when roles are absent).
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema app from anon';
    execute 'revoke all on all tables in schema app from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on schema app from authenticated';
    execute 'revoke all on all tables in schema app from authenticated';
  end if;

  for r in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', r.tablename);
    execute format('revoke all on app.%I from public', r.tablename);
    execute format('create policy %I on app.%I for all to a1_app using (true) with check (true)',
                   'a1_app_all_' || r.tablename, r.tablename);
    execute format('grant select, insert, update, delete on app.%I to a1_app', r.tablename);
  end loop;
end $$;

grant usage, select on all sequences in schema app to a1_app;
grant execute on all functions in schema app to a1_app;

-- Append-only tables: no UPDATE / DELETE for the application role.
revoke update, delete on app.audit_logs             from a1_app;
revoke update, delete on app.login_attempts         from a1_app;
revoke update, delete on app.sales_transaction_items from a1_app;
revoke update, delete on app.content_versions       from a1_app;
revoke update, delete on app.document_extractions   from a1_app;
revoke delete         on app.sales_transactions     from a1_app;  -- void instead
revoke delete         on app.financial_adjustments  from a1_app;
revoke update         on app.financial_adjustments  from a1_app;
revoke delete         on app.expenses               from a1_app;  -- void instead
revoke delete         on app.promotion_redemptions  from a1_app;  -- reverse instead
revoke delete         on app.menu_item_price_history from a1_app;
revoke delete         on app.menu_item_cost_history  from a1_app;
revoke delete         on app.documents              from a1_app;  -- soft delete (deleted_at)

-- Reference tables are read-only to the app (changed via migrations).
revoke insert, update, delete on app.roles            from a1_app;
revoke insert, update, delete on app.permissions      from a1_app;
revoke insert, update, delete on app.role_permissions from a1_app;
revoke insert, update, delete on app.payment_methods  from a1_app;
