-- Menu photos supplied by the owner (Dec 2026).
--
-- Attaches the supplied dish photos whose printed name clearly matches a dish
-- already on the menu. The image files ship with the website under
-- /brand/menu/ (originals in assets/source/menu-photos/); every other supplied
-- photo is listed in Admin > Menu > Photo library for staff to attach.
--
-- The stall's menu boards say "photos for illustration purposes only", so the
-- photos are attached with is_real_photo = false and the website labels them
-- "Illustrative photo".
--
-- Data only, no schema change. Safe to run more than once: a dish is skipped
-- if it already has any photo (so nothing an admin uploaded is replaced), or
-- if the dish doesn't exist.
--
-- Run this AFTER the website update that includes /brand/menu/ is live.

insert into app.menu_item_images (menu_item_id, storage_path, alt_text, is_cover, is_real_photo, width, height, display_order)
select m.id, v.storage_path, v.alt_text, true, false, v.width, v.height, 0
  from (values
  ('2-pcs-chicken-meal', '/brand/menu/a1-family-2-pcs-chicken-meal.webp', 'Two pieces of fried chicken with french fries and a bread bun', 312, 254),
  ('3-pcs-chicken', '/brand/menu/a1-family-3-pcs-chicken-meal.webp', 'Three pieces of fried chicken with french fries and a bread bun', 312, 256),
  ('chicken-burger', '/brand/menu/a1-family-chicken-burger.webp', 'Chicken burger with lettuce and cheese in a sesame bun', 312, 258),
  ('black-pepper-chicken-chop', '/brand/menu/a1-family-black-pepper-chicken-chop.webp', 'Black pepper chicken chop with baked beans, coleslaw, french fries and a bread bun', 312, 255),
  ('chicken-cutlet-rice', '/brand/menu/a1-family-chicken-cutlet-rice.webp', 'Breaded chicken cutlet with rice and coleslaw', 312, 255),
  ('chicken-cutlet', '/brand/menu/a1-family-chicken-cutlet.webp', 'Breaded chicken cutlet with baked beans, coleslaw, french fries and a bread bun', 312, 251),
  ('chicken-wing', '/brand/menu/a1-family-chicken-wing.webp', 'Fried chicken wings on a plate', 312, 235)
  ) as v(slug, storage_path, alt_text, width, height)
  join app.menu_items m on m.slug = v.slug
 where not exists (select 1 from app.menu_item_images i where i.menu_item_id = m.id);
