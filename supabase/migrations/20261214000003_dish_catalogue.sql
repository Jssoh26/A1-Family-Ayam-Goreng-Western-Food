-- Complete dish catalogue from the owner's dish photos (Dec 2026).
--
-- The owner's ZIP of 24 dish photos (A1_family_dish_items.zip) names one dish
-- per photo (English and Chinese label printed under the photo). Seven matched
-- dishes already on the menu (20261213000002_menu_photos.sql). This adds the
-- other seventeen as menu items, each with its photo as the cover.
--
-- What is NOT invented: no prices (they stay "Ask at stall", like the rest of
-- the menu, until the owner confirms them), no descriptions. Names are the
-- printed labels, written out in full ("BLK" -> "Black", "W/" -> "with").
-- Every new dish is marked needs_verification, and source_note says what to
-- check. Admin > Menu > Flag "Needs verification" lists them.
--
-- The photos are marked illustrative (is_real_photo = false) because the
-- stall's menu boards say "photos for illustration purposes only".
--
-- Data only, no schema change. Safe to run more than once: an existing slug is
-- left alone, and a photo is only added to a dish that has none.
--
-- Run this AFTER the website update that includes /brand/menu/ is live.

-- A category for the aglio olio and carbonara dishes, listed after
-- "Western Food with Rice / Spaghetti" and before "Burgers" (same display
-- order as Burgers; equal orders sort by name).
insert into app.menu_categories (slug, name, name_zh, display_order, course, rank_by_popularity)
select 'aglio-olio-and-carbonara', 'Aglio Olio & Carbonara', '蒜蓉 / 白酱意大利面',
       coalesce((select display_order from app.menu_categories where slug = 'burgers'), 4), 'main', false
 where not exists (select 1 from app.menu_categories where slug = 'aglio-olio-and-carbonara');

with base as (
  select 'Added from the owner''s dish photos (Dec 2026); name taken from the label printed on the photo. Confirm the name, price, description and availability.'::text as note
),
items(cat, slug, name, name_zh, extra, file, alt, w, h, ord) as (values
  ('western-grill', 'chicken-sausages-with-eggs', 'Chicken Sausages with Eggs', '鸡香肠+蛋', null,
     'a1-family-chicken-sausages-with-eggs.webp', 'Chicken sausages with a fried egg, baked beans, coleslaw and french fries', 312, 254, 8),
  ('rice-and-spaghetti', 'chicken-chop-rice', 'Chicken Chop Rice', '鸡扒饭',
     ' Check it is not the same dish as "Chicken Chop": the boards list Chicken Chop Rice and Black Pepper Chicken Chop, but no plain Chicken Chop.',
     'a1-family-chicken-chop-rice.webp', 'Grilled chicken chop with brown sauce, rice and coleslaw', 312, 256, 9),
  ('rice-and-spaghetti', 'chicken-wings-rice', 'Chicken Wings Rice', '鸡翅饭', null,
     'a1-family-chicken-wings-rice.webp', 'Fried chicken wings with rice and coleslaw', 312, 256, 10),
  ('rice-and-spaghetti', 'black-pepper-chicken-cutlet-rice', 'Black Pepper Chicken Cutlet Rice', '黑椒鸡吉利饭', null,
     'a1-family-black-pepper-chicken-cutlet-rice.webp', 'Breaded chicken cutlet with black pepper sauce, rice and coleslaw', 312, 235, 11),
  ('rice-and-spaghetti', 'cod-fish-cutlet-rice', 'Cod Fish Cutlet Rice', '雪鱼扒饭', null,
     'a1-family-cod-fish-cutlet-rice.webp', 'Breaded cod fish cutlets with rice and coleslaw', 312, 254, 12),
  ('aglio-olio-and-carbonara', 'aglio-olio', 'Aglio Olio', '蒜蓉意大利面', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio.webp', 'Aglio olio spaghetti garnished with coriander', 312, 255, 1),
  ('aglio-olio-and-carbonara', 'aglio-olio-black-pepper-chicken-chop', 'Aglio Olio Black Pepper Chicken Chop', '蒜蓉意大利面黑椒鸡扒', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio-black-pepper-chicken-chop.webp', 'Black pepper chicken chop on aglio olio spaghetti, garnished with coriander', 312, 242, 2),
  ('aglio-olio-and-carbonara', 'aglio-olio-chicken-cutlet', 'Aglio Olio Chicken Cutlet', '蒜蓉意大利面鸡扒', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio-chicken-cutlet.webp', 'Breaded chicken cutlet on aglio olio spaghetti, garnished with coriander', 312, 255, 3),
  ('aglio-olio-and-carbonara', 'aglio-olio-fish-cutlet', 'Aglio Olio Fish Cutlet', '蒜蓉意大利面鱼扒', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio-fish-cutlet.webp', 'Breaded fish cutlet on aglio olio spaghetti, garnished with coriander', 312, 255, 4),
  ('aglio-olio-and-carbonara', 'aglio-olio-cod-fish-cutlet', 'Aglio Olio Cod Fish Cutlet', '蒜蓉意大利面雪鱼扒', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio-cod-fish-cutlet.webp', 'Breaded cod fish cutlet on aglio olio spaghetti, garnished with coriander', 312, 255, 5),
  ('aglio-olio-and-carbonara', 'aglio-olio-lamb-shoulder', 'Aglio Olio Lamb Shoulder', '蒜蓉意大利面羊扒', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio-lamb-shoulder.webp', 'Grilled lamb shoulder chop on aglio olio spaghetti, garnished with coriander', 312, 255, 6),
  ('aglio-olio-and-carbonara', 'aglio-olio-ribeye-steak', 'Aglio Olio Ribeye Steak', '蒜蓉意大利面牛扒', ' The aglio olio dishes are not on the menu-board banner, so check they are still sold.',
     'a1-family-aglio-olio-ribeye-steak.webp', 'Ribeye steak with brown sauce on aglio olio spaghetti, garnished with coriander', 312, 255, 7),
  ('aglio-olio-and-carbonara', 'carbonara', 'Carbonara', '白酱意大利面', ' Carbonara is not on the menu-board banner, so check it is still sold.',
     'a1-family-carbonara.webp', 'Carbonara spaghetti in cream sauce', 312, 251, 8),
  ('burgers', 'burger-and-french-fries', 'Burger + French Fries', '汉堡薯条', ' The label does not say which burger comes in this set: add that to the name or description.',
     'a1-family-burger-and-french-fries.webp', 'Burger in a sesame bun with french fries', 312, 254, 8),
  ('sides', 'cheese-fries', 'Cheese Fries', '起司薯条', null,
     'a1-family-cheese-fries.webp', 'French fries topped with shredded cheese and mayonnaise', 312, 254, 3),
  ('sides', 'chicken-nuggets', 'Chicken Nuggets', '麦金鸡', null,
     'a1-family-chicken-nuggets.webp', 'Chicken nuggets on a plate', 312, 255, 4),
  ('sides', 'cheese-sausages-with-bun', 'Cheese Sausages with Bun (each)', '芝士香肠面包(每个)',
     ' Placed under Side Dishes because it is sold each; move it to Burgers if that fits better. The menu-board banner calls it "Cheese Sausages with Egg Bun".',
     'a1-family-cheese-sausages-with-bun.webp', 'Cheese sausages in sesame buns with ketchup and mayonnaise', 312, 254, 5)
),
added as (
  insert into app.menu_items (slug, category_id, name, name_zh, status, is_available, needs_verification, is_featured, source_note, display_order)
  select i.slug, c.id, i.name, i.name_zh, 'published', true, true, false, (select note from base) || coalesce(i.extra, ''), i.ord
    from items i join app.menu_categories c on c.slug = i.cat
   where not exists (select 1 from app.menu_items m where m.slug = i.slug)
  returning id, slug
)
insert into app.menu_item_images (menu_item_id, storage_path, alt_text, is_cover, is_real_photo, width, height, display_order)
select m.id, '/brand/menu/' || i.file, i.alt, true, false, i.w, i.h, 0
  from items i
  join (select id, slug from added union select id, slug from app.menu_items) m on m.slug = i.slug
 where not exists (select 1 from app.menu_item_images x where x.menu_item_id = m.id);
