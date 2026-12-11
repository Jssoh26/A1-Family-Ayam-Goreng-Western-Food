-- Our Journey photos and the editorial "Featured in" section.
--
-- Timeline entries can carry ONE photograph. Only real photographs of the
-- business may be attached (no AI-generated or stock images): the admin must
-- confirm this, and the constraint below refuses an image without that
-- confirmation and alt text.
--
-- Media features gain a verified publication date (with its precision, so a
-- year-only date is never shown as a full date), an optional publisher logo and
-- an optional thumbnail that may only be shown when permission is recorded.

alter table app.timeline_entries
  add column image_path    text,
  add column image_alt     text,
  add column image_caption text,
  add column image_credit  text,
  add column image_is_real boolean not null default false,
  add constraint timeline_image_path_safe check (image_path is null or image_path ~ '^public/journey/[a-z0-9-]+\.(jpg|png|webp)$'),
  add constraint timeline_image_real check (image_path is null or (image_is_real and coalesce(length(trim(image_alt)), 0) >= 3));

alter table app.media_features
  add column published_on         date,
  add column date_precision       text not null default 'year' check (date_precision in ('day', 'month', 'year')),
  add column date_verified        boolean not null default false,
  add column logo_path            text,
  add column logo_alt             text,
  add column thumbnail_path       text,
  add column thumbnail_alt        text,
  add column thumbnail_permission text,
  add column updated_by           uuid references app.users(id),
  add column updated_at           timestamptz not null default now(),
  -- Static logos live under /brand/press/ in the site's own files; uploaded ones under public/press/ in storage.
  add constraint media_logo_path_safe check (logo_path is null or logo_path ~ '^(/brand/press/[a-z0-9-]+|public/press/[a-z0-9-]+)\.(jpg|png|webp|svg)$'),
  add constraint media_thumb_path_safe check (thumbnail_path is null or thumbnail_path ~ '^public/press/[a-z0-9-]+\.(jpg|png|webp)$'),
  add constraint media_thumb_permission check (thumbnail_path is null or (coalesce(length(trim(thumbnail_permission)), 0) >= 3 and coalesce(length(trim(thumbnail_alt)), 0) >= 3)),
  add constraint media_logo_alt check (logo_path is null or coalesce(length(trim(logo_alt)), 0) >= 3);

create trigger media_features_touch before update on app.media_features for each row execute function app.touch_updated_at();

-- Keep the year column in step with the date when one is recorded.
update app.media_features set published_on = date '2012-12-08', date_precision = 'day', date_verified = true
 where url = 'https://ahat247.wordpress.com/2012/12/08/a1-family-ayam-goreng-western-food-everyday-come-coffeeshop/';

-- Tidbits: the year (2019) is recorded in PROJECT_LOG.md; no exact day is verified.
-- The logo is the publisher's own masthead, supplied by the owner for this feature.
update app.media_features set published_on = date '2019-01-01', date_precision = 'year', date_verified = true,
       logo_path = '/brand/press/tidbits-mag.png', logo_alt = 'Tidbits'
 where url = 'https://tidbitsmag.com/western-food-stalls/';
