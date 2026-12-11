-- A1 Family: run ONCE in the Supabase SQL Editor, AFTER supabase-setup.sql.
-- Lets the app's restricted database user (a1_app) log in with a new random
-- password, and also generates APP_ENCRYPTION_KEY and CRON_SECRET.
-- Copy the three values from the result straight into your hosting settings.
-- They are not stored anywhere else. If you lose them, run this again; the
-- encryption key must stay the same once people have set up two-factor sign-in.
select set_config('a1.app_pw', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), false);
do $$ begin execute format('alter role a1_app with login password %L', current_setting('a1.app_pw')); end $$;
select current_setting('a1.app_pw') as app_password,
       encode(decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64') as app_encryption_key,
       replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') as cron_secret;
