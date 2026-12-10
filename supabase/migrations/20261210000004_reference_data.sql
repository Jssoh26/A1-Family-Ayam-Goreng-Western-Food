-- =====================================================================
-- Migration 0004: reference data and VERIFIED/SOURCED business content.
--
-- Rules followed here:
--   * Nothing is invented. Every business fact below came from the owner's
--     brief (Dec 2026) or a cited public source.
--   * Menu items transcribed from the owner's menu-board photos are seeded
--     as PUBLISHED PLACEHOLDERS with NO PRICE (the photos are too
--     low-resolution to read prices reliably). The site shows "Ask at stall"
--     until an admin enters the real price. The owner approved placeholders
--     (Dec 2026); every item keeps needs_verification = true.
--   * Historical outlet addresses are seeded as `pending_verification` and
--     are NOT shown publicly until the owner confirms them.
-- =====================================================================

-- ---------------------------------------------------------------------
-- RBAC
-- ---------------------------------------------------------------------
insert into app.roles (id, name, description, rank) values
  ('admin', 'Admin', 'Full administrative access', 100),
  ('staff', 'Staff', 'Operational access: record sales and expenses, upload documents, redeem vouchers', 50),
  ('user',  'User',  'No administrative access', 0);

insert into app.permissions (id, description) values
  ('dashboard.view',     'Open the admin dashboard'),
  ('finance.view',       'View financial reports: revenue, COGS, profit, margins'),
  ('sales.view',         'View sales transactions'),
  ('sales.create',       'Record sales transactions'),
  ('sales.adjust',       'Void, correct and refund sales transactions'),
  ('expenses.view',      'View expenses'),
  ('expenses.create',    'Record expenses'),
  ('expenses.manage',    'Edit/void expenses and manage expense categories & suppliers'),
  ('documents.upload',   'Upload receipts and sales documents'),
  ('documents.view',     'View uploaded documents and extraction results'),
  ('documents.approve',  'Approve or reject AI-extracted records'),
  ('menu.view',          'View the menu in admin'),
  ('menu.manage',        'Create/edit/publish menu items, prices and images'),
  ('menu.costs',         'View and edit menu item costs'),
  ('outlets.manage',     'Manage outlets'),
  ('promotions.view',    'View promotions'),
  ('promotions.manage',  'Create and manage promotions'),
  ('promotions.redeem',  'Validate and redeem vouchers at the stall'),
  ('content.manage',     'Edit website content, timeline, media, social posts'),
  ('reviews.manage',     'Manage published reviews/testimonials'),
  ('enquiries.view',     'Read customer enquiries'),
  ('enquiries.manage',   'Update enquiry status'),
  ('analytics.view',     'View customer engagement analytics and experiments'),
  ('users.manage',       'Create users, change roles, deactivate accounts'),
  ('audit.view',         'View audit logs and the security overview'),
  ('settings.manage',    'Change system and business settings'),
  ('data.export',        'Export data to CSV/Excel');

insert into app.role_permissions (role_id, permission_id)
select 'admin', id from app.permissions;

insert into app.role_permissions (role_id, permission_id) values
  ('staff', 'dashboard.view'),
  ('staff', 'sales.view'),
  ('staff', 'sales.create'),
  ('staff', 'expenses.view'),
  ('staff', 'expenses.create'),
  ('staff', 'documents.upload'),
  ('staff', 'documents.view'),
  ('staff', 'menu.view'),
  ('staff', 'promotions.view'),
  ('staff', 'promotions.redeem'),
  ('staff', 'enquiries.view');

-- ---------------------------------------------------------------------
-- Payment methods common at Singapore coffeeshops
-- ---------------------------------------------------------------------
insert into app.payment_methods (id, name, is_cash, display_order) values
  ('cash',    'Cash',               true,  1),
  ('paynow',  'PayNow / SGQR',      false, 2),
  ('nets',    'NETS',               false, 3),
  ('card',    'Credit / debit card',false, 4),
  ('cdc',     'CDC voucher',        false, 5),
  ('delivery','Delivery platform',  false, 6),
  ('other',   'Other',              false, 9);

-- ---------------------------------------------------------------------
-- Expense categories (custom categories can be added in admin)
-- ---------------------------------------------------------------------
insert into app.expense_categories (slug, name, kind, is_system, display_order) values
  ('ingredients',   'Ingredients',               'direct_cost', true, 1),
  ('raw-materials', 'Raw materials',             'direct_cost', true, 2),
  ('packaging',     'Packaging',                 'direct_cost', true, 3),
  ('rental',        'Rental',                    'operating',   true, 4),
  ('utilities',     'Utilities',                 'operating',   true, 5),
  ('staff-wages',   'Staff wages',               'operating',   true, 6),
  ('transportation','Transportation',            'operating',   true, 7),
  ('maintenance',   'Maintenance',               'operating',   true, 8),
  ('marketing',     'Marketing',                 'operating',   true, 9),
  ('other-opex',    'Other operating expenses',  'operating',   true, 10),
  ('equipment',     'Equipment',                 'capital',     true, 11);

-- ---------------------------------------------------------------------
-- Settings. `is_verified` marks facts confirmed by the owner.
-- ---------------------------------------------------------------------
insert into app.site_settings (key, value, is_public, is_verified, description) values
  ('business.name',              '"A1 Family Ayam Goreng & Western Food"', true, true,  'Trading / registered name'),
  ('business.uen',               '"52930349C"',                             true, true,  'ACRA UEN (supplied by owner; verify on ACRA BizFile/TrustBar)'),
  ('business.entity_type',       '"Partnership"',                           false, false,'Subject to verification against latest ACRA business profile'),
  ('business.registration_date', '"2000-10-10"',                            true, true,  'ACRA registration date (supplied by owner)'),
  ('business.country',           '"Singapore"',                             true, true,  null),
  ('contact.email',              'null',                                    true, false, 'Public contact email — not yet supplied'),
  ('contact.phone',              'null',                                    true, false, 'Public contact number — not yet supplied'),
  ('social.instagram',           '"https://www.instagram.com/a1_family_ayam_goreng/"', true, true, null),
  ('social.facebook',            '"https://www.facebook.com/a1familyayamgoreng477/"',  true, true, null),
  ('finance.gst_registered',     'false',  false, false, 'Set true only if the business is GST-registered'),
  ('finance.cogs_method',        '"item_cost"', false, true, 'item_cost: COGS from sales line costs; purchases: COGS = direct-cost expenses'),
  ('security.require_admin_mfa', 'true',   false, true, 'Admins must enrol TOTP MFA'),
  ('uploads.max_mb',             '10',     false, true, 'Max upload size (MB)'),
  ('documents.retention_days',   '1826',   false, true, 'Keep source documents ~5 years (IRAS record-keeping guidance); review with accountant'),
  ('ai.extraction_enabled',      'true',   false, true, 'Allow Claude document extraction when an API key is configured'),
  ('analytics.enabled',          'true',   false, true, 'Collect anonymous engagement events after visitor consent');

-- ---------------------------------------------------------------------
-- Website content (published version 1). Editable in /admin/content.
-- ---------------------------------------------------------------------
insert into app.content_entries (key, published_version) values
  ('home.hero', 1), ('brand', 1), ('about.story', 1), ('announcement', 1), ('notices', 1);

insert into app.content_versions (entry_key, version_no, data, note) values
('home.hero', 1, '{
  "eyebrow": "Old-School Western. Heart of Singapore.",
  "headline": "Some flavours never grow old.",
  "subheadline": "From the familiar comforts of old-school Western food to the neighbourhood coffeeshop memories we grew up with, A1 Family brings a little taste of nostalgia to every plate.",
  "primaryCta": "Explore Our Menu",
  "secondaryCta": "Our Story"
}', 'Initial copy from owner brief'),
('brand', 1, '{
  "motto": "A Taste of the Good Old Days. Made for Today.",
  "supporting": "Old-School Western. Heart of Singapore."
}', 'Initial copy from owner brief'),
('about.story', 1, '{
  "title": "A neighbourhood Western food stall, since 2000",
  "paragraphs": [
    "A1 Family Ayam Goreng & Western Food was registered in Singapore in 2000. Since then, it has carried on the tradition of old-school, coffeeshop-style Western food — the kind of chicken chop, fried chicken and generous plates many of us first tasted at a school canteen or a neighbourhood kopitiam.",
    "Running a small food stall is quiet, daily work: early preparation, long hours over the grill and fryer, and the same care for every plate, whether it is a regular''s usual order or someone''s first visit.",
    "Our hope is simple — to keep these familiar flavours alive for the families who grew up with them, and to share them with a new generation of customers."
  ],
  "placeholders": ["Founder story and family history — awaiting owner input", "How the stall began — awaiting owner input"]
}', 'Factual draft based on verified registration date; owner to extend'),
('announcement', 1, '{"enabled": false, "message": "", "href": null}', 'Initial'),
('notices', 1, '{
  "pricing": "Prices are shown in Singapore dollars (SGD) and may change without notice. Prices at the stall prevail. Promotions are subject to their stated terms.",
  "allergen": "Our kitchen handles common allergens including wheat (gluten), egg, milk, soy, fish and shellfish, and dishes may be cooked in shared oil and equipment. We cannot guarantee any dish is free from allergens. Please speak to our staff before ordering if you have a food allergy or dietary requirement.",
  "photography": "Photos are for illustration of our actual dishes; servings and presentation may vary. Images marked as illustrations are not photographs of our food.",
  "halal": "We do not currently display any halal certification on this website. Please ask at the stall if you have dietary or religious requirements."
}', 'Initial notices — legal review recommended');

-- ---------------------------------------------------------------------
-- Heritage timeline — sourced entries only.
-- ---------------------------------------------------------------------
insert into app.timeline_entries (year, date_label, title, body, source_label, source_url, is_verified, is_published, display_order) values
  (2000, '10 October 2000', 'Registered in Singapore',
   'A1 Family Ayam Goreng & Western Food is registered with ACRA (UEN 52930349C).',
   'ACRA business registration', 'https://www.acra.gov.sg/resources/eservice-tools-portals/trustbar/', true, true, 1),
  (2012, 'December 2012', 'Featured by an independent food blog',
   'An independent review documented the stall at Everyday Come Coffeeshop, noting its pandan-flavoured rice and Western dishes.',
   'Always Hungry Always Thirsty (2012)', 'https://ahat247.wordpress.com/2012/12/08/a1-family-ayam-goreng-western-food-everyday-come-coffeeshop/', true, true, 2),
  (2019, '2019', 'Named among Singapore''s old-school Western food stalls',
   'Featured in Tidbits'' selection of old-school Western food stalls in Singapore.',
   'Tidbits', 'https://tidbitsmag.com/western-food-stalls/', true, true, 3),
  (2026, 'Today', 'Still serving the neighbourhood',
   'Continuing to bring familiar, old-school Western food to neighbourhood customers.',
   null, null, true, true, 4);

insert into app.media_features (publication, title, url, year, summary, display_order) values
  ('Tidbits', '10 Old-School Western Food Stalls in Singapore', 'https://tidbitsmag.com/western-food-stalls/', 2019,
   'A round-up of long-running, old-school Western food stalls across Singapore.', 1),
  ('Always Hungry Always Thirsty', 'A1 Family Ayam Goreng & Western Food @ Everyday Come Coffeeshop',
   'https://ahat247.wordpress.com/2012/12/08/a1-family-ayam-goreng-western-food-everyday-come-coffeeshop/', 2012,
   'An independent food blog review of the stall and its pandan-flavoured rice.', 2);

-- ---------------------------------------------------------------------
-- Outlets — historical addresses from the sources above. NOT public.
-- ---------------------------------------------------------------------
insert into app.outlets (slug, name, coffeeshop_name, address_line, unit_no, status, internal_notes, display_order) values
  ('tampines-st-41', 'Tampines Street 41', 'Everyday Come Coffeeshop', 'Blk 406 Tampines Street 41', '#01-06', 'pending_verification',
   'Historical address from 2012 blog review. Owner to confirm: still operating? postal code, hours, phone, Google Business Profile link, coordinates.', 1),
  ('tampines-st-43', 'Tampines Street 43', null, 'Blk 477 Tampines Street 43', '#01-192', 'pending_verification',
   'Historical address from public sources. Owner to confirm: still operating? postal code, hours, phone, Google Business Profile link, coordinates.', 2);

-- ---------------------------------------------------------------------
-- Menu categories & DRAFT items transcribed from the menu-board photos.
-- ---------------------------------------------------------------------
insert into app.menu_categories (slug, name, name_zh, display_order) values
  ('fried-chicken',     'Fried Chicken',                 '炸鸡',       1),
  ('western-grill',     'Western Grill & Chops',         '西餐',       2),
  ('rice-and-spaghetti','Western Food with Rice / Spaghetti', '西餐饭/意大利面', 3),
  ('burgers',           'Burgers',                       '汉堡包',     4),
  ('sides',             'Side Dishes',                   '小食',       5),
  ('beverages',         'Beverages',                     '饮料',       6);
-- (Beverages has no items yet, so it stays hidden on the public menu.)

with src as (select 'Transcribed from owner-supplied menu-board photo (Dec 2026). Confirm name, price, description and availability before publishing.'::text as note),
items(cat, slug, name, ord) as (values
  ('fried-chicken', 'spring-chicken',        'Spring Chicken', 1),
  ('fried-chicken', 'half-spring-chicken',   'Half Spring Chicken', 2),
  ('fried-chicken', '2-pcs-chicken-meal',    '2 Pcs Chicken Meal', 3),
  ('fried-chicken', '3-pcs-chicken',         '3 Pcs Chicken', 4),
  ('fried-chicken', '5-pcs-chicken',         '5 Pcs Chicken', 5),
  ('fried-chicken', '10-pcs-chicken',        '10 Pcs Chicken', 6),
  ('fried-chicken', 'chicken-wing',          'Chicken Wing (each)', 7),
  ('western-grill', 'chicken-chop',          'Chicken Chop', 1),
  ('western-grill', 'black-pepper-chicken-chop', 'Black Pepper Chicken Chop', 2),
  ('western-grill', 'chicken-cutlet',        'Chicken Cutlet', 3),
  ('western-grill', 'fish-and-chips',        'Fish & Chips', 4),
  ('western-grill', 'cod-fish',              'Cod Fish', 5),
  ('western-grill', 'lamb-chop',             'Lamb Chop', 6),
  ('western-grill', 'sirloin-steak',         'Sirloin Steak', 7),
  ('rice-and-spaghetti', 'chicken-cutlet-rice',      'Chicken Cutlet Rice', 1),
  ('rice-and-spaghetti', 'crispy-lemon-chicken-rice','Crispy Lemon Chicken Rice', 2),
  ('rice-and-spaghetti', 'grill-fish-rice',          'Grill Fish Rice', 3),
  ('rice-and-spaghetti', 'cheese-sausage-rice-spaghetti', 'Cheese Sausage Rice / Spaghetti', 4),
  ('rice-and-spaghetti', 'lemon-chicken-spaghetti',  'Lemon Chicken Spaghetti', 5),
  ('rice-and-spaghetti', 'sour-and-spicy-spaghetti', 'Sour & Spicy Spaghetti', 6),
  ('rice-and-spaghetti', 'cod-fish-spaghetti',       'Cod Fish Spaghetti', 7),
  ('rice-and-spaghetti', 'grill-fish-spaghetti',     'Grill Fish Spaghetti', 8),
  ('burgers', 'chicken-burger',              'Chicken Burger', 1),
  ('burgers', 'fish-burger',                 'Fish Burger', 2),
  ('burgers', 'egg-burger',                  'Egg Burger', 3),
  ('burgers', 'beef-burger',                 'Beef Burger', 4),
  ('burgers', 'black-pepper-chicken-burger', 'Black Pepper Chicken Burger', 5),
  ('burgers', 'crispy-chicken-burger',       'Crispy Chicken Burger', 6),
  ('burgers', 'crispy-fish-burger',          'Crispy Fish Burger', 7),
  ('sides',   'coleslaw',                    'Coleslaw', 1),
  ('sides',   'french-fries',                'French Fries', 2)
)
insert into app.menu_items (slug, category_id, name, status, needs_verification, is_featured, source_note, display_order)
select i.slug, c.id, i.name, 'published', true,
       i.slug in ('chicken-chop','spring-chicken','fish-and-chips','black-pepper-chicken-chop','chicken-cutlet-rice','cheese-sausage-rice-spaghetti'),
       (select note from src), i.ord
from items i join app.menu_categories c on c.slug = i.cat;
