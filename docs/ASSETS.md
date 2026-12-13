# Brand and menu assets

This covers the company assets supplied by the owner on 13 Dec 2026: what was supplied, where each file is used, and what still needs checking.

**Originals.** Untouched copies of every supplied file the website uses are kept in `assets/source/`. That folder is not served on the website; it is the recoverable backup. Every web file can be rebuilt from it.

## Inventory

| # | Supplied file | What it is | Size | Category | Used on the site? |
|---|---|---|---|---|---|
| 1 | `A1_family_dish_items.zip` (24 JPEGs) | Studio-style dish photos from the stall's menu boards. Each has the dish name printed under it in English and Chinese. | 312 × 312 px each (WhatsApp-compressed) | Menu photography | Yes. See "Dish photos" |
| 2 | Logo (chat image 26) | Official logo: chick in a chef's hat, "Family Ayam Goreng & Western Food" arc. Dark charcoal background, no transparency. | 350 × 351 px JPEG | Logo | Yes. Replaces the old logo everywhere |
| 3 | Menu-board banner, full (chat image 27) | Long strip: numbered dishes 1–38 plus sides, and the logo. Prices hidden. | 2000 × 358 px | Banner | Yes. Menu page |
| 4 | Menu-board banner, signature dishes (chat image 29) | Shorter strip: dishes 1–25 and the logo. Prices hidden. | 2000 × 483 px | Banner | Yes. Home page |
| 5 | Menu-board composite (chat image 28) | Printed price board, two photo boards, an "01-354" stall banner and "Manage By: A1 Family Restaurant Bistro". | 2000 × 1428 px | Reference only | **No.** It shows unverified prices and business details that aren't confirmed. Not committed to the public repository. |
| 6 | Laminated price menu (chat image 30) | Photo of a laminated menu with price stickers and a green crescent-and-star symbol. | 2000 × 1399 px | Reference only | **No.** It shows unverified prices, and the symbol could be read as a halal claim, which is not verified. Not committed. |

Both menu boards print **"PHOTOS FOR ILLUSTRATION PURPOSES ONLY / 照片只供参考"**. So the dish photos are treated as illustrative: they are stored with `is_real_photo = false`, and the website shows an "Illustrative photo" label on them (in each language).

## Logo

Made from the supplied logo (no redrawing, same proportions).

| File | Size | Used for |
|---|---|---|
| `public/brand/a1-family-ayam-goreng-logo-badge.webp` | 400 × 400, transparent outside a circle | Header and mobile menu, footer, hero badge, "photo coming soon" tiles, 404 pages, admin sign-in and admin sidebar |
| `public/brand/a1-family-ayam-goreng-logo.png` | 400 × 400, charcoal square | Social sharing image (`/opengraph-image`) and the `logo` in the structured data |
| `src/app/icon.png` | 192 × 192, round | Browser tab and app icon |
| `src/app/apple-icon.png` | 180 × 180, square | iPhone/iPad home-screen icon (iOS rounds the corners) |
| `src/app/favicon.ico` | 16/32/48 | Classic favicon |

Processing:

- The background's JPEG noise was flattened to its exact charcoal colour (`#201e1f`). Nothing else in the artwork was changed.
- The canvas was padded so the round crop doesn't clip any lettering.

The logo's white lettering needs its dark background, so the logo is a round dark badge rather than a fully transparent cut-out. That keeps it readable on light, dark and yellow backgrounds.

**Old logo URLs.** The old files (`/brand/a1-logo.png`, `/brand/a1-logo-256.webp`) are kept in `assets/source/previous-logo/`. Their old addresses permanently redirect (308) to the new files, so links already shared or cached keep working (`next.config.ts`).

**Not changed:** the genuine photos of the stall (`stall-front.jpg`, `menu-board-*.jpg`, and the hero video made from them) show the real signboard as photographed.

## Dish photos

**Web copies.** The printed name band was cropped off each photo, because the dish name is shown as text on the website (and translated there). The result was saved as WebP under `public/brand/menu/` with a descriptive name, e.g. `a1-family-chicken-burger.webp`. Next.js then serves AVIF/WebP at the right size for each screen.

**Which dish shows which photo** is stored in the database (`app.menu_item_images`), like any uploaded photo. It is not hardcoded.

**Photo library.** All 24 photos are listed in Admin → Menu → **Photo library** (`src/lib/photo-library.ts`). From there, staff with menu-management permission can attach any of them to any dish.

### Attached automatically (printed name clearly matches a dish on the menu)

Migration `20261213000002_menu_photos.sql` attaches these as the cover photo, marked illustrative. It skips any dish that already has a photo.

| Photo (printed name) | Dish on the website | File |
|---|---|---|
| 2 PCS MEAL / 两片装 | 2 Pcs Chicken Meal | `a1-family-2-pcs-chicken-meal.webp` |
| 3 PCS MEAL / 三片装 | 3 Pcs Chicken ¹ | `a1-family-3-pcs-chicken-meal.webp` |
| CHICKEN BURGER / 鸡汉堡 | Chicken Burger | `a1-family-chicken-burger.webp` |
| BLK PEPPER CHICKEN CHOP / 黑椒鸡扒 | Black Pepper Chicken Chop | `a1-family-black-pepper-chicken-chop.webp` |
| CHICKEN CUTLET RICE / 鸡吉利饭 | Chicken Cutlet Rice | `a1-family-chicken-cutlet-rice.webp` |
| CHICKEN CUTLET / 鸡吉利 | Chicken Cutlet | `a1-family-chicken-cutlet.webp` |
| CHICKEN WING (MIN. 2 PCS) / 鸡翅膀 | Chicken Wing (each) | `a1-family-chicken-wing.webp` |

¹ On the menu board, this line is "三片装 3 PCS MEAL" (fries and a bun included). The website calls it "3 Pcs Chicken". The name was not changed. The owner may want to correct it.

### Not attached: waiting for staff review (Photo library → "Not on any dish")

These dishes are on the menu boards but not (yet) on the website menu. Some are close to a website dish but not clearly the same, so they were left for a person to decide.

| Printed name | Nearest website dish (not the same) |
|---|---|
| AGLIO OLIO BLACK PEPPER CHICKEN CHOP / CHICKEN CUTLET / COD FISH CUTLET / FISH CUTLET / LAMB SHOULDER / RIBEYE STEAK, and plain AGLIO OLIO (7 photos) | none (no aglio olio dishes on the website yet) |
| BLACK PEPPER CHICKEN CUTLET RICE | Chicken Cutlet Rice |
| BURGER + FRENCH FRIES | the burgers (it doesn't say which burger) |
| CARBONARA | none |
| CHEESE FRIES | French Fries |
| CHEESE SAUSAGES W/BUN (EACH) | Cheese Sausage Rice / Spaghetti (different dish) |
| CHICKEN CHOP RICE | Chicken Chop (served with rice here) |
| CHICKEN SAUSAGES W/EGGS | none |
| CHICKEN NUGGETS | none |
| CHICKEN WINGS RICE | Chicken Wing (each) |
| COD FISH CUTLET RICE | Cod Fish |

### Website dishes still without a photo (24)

Spring Chicken, Half Spring Chicken, 5 Pcs Chicken, 10 Pcs Chicken, Chicken Chop, Fish & Chips, Cod Fish, Lamb Chop, Sirloin Steak, Crispy Lemon Chicken Rice, Grill Fish Rice, Cheese Sausage Rice / Spaghetti, Lemon Chicken Spaghetti, Sour & Spicy Spaghetti, Cod Fish Spaghetti, Grill Fish Spaghetti, Fish Burger, Egg Burger, Beef Burger, Black Pepper Chicken Burger, Crispy Chicken Burger, Crispy Fish Burger, Coleslaw, French Fries.

They show the branded "Photo coming soon" tile, never a stock picture.

**Quality note.** The supplied photos are 312 px wide, so they look soft on large screens. If the original, larger files exist (from the menu-board designer or printer), replace each one with "Replace file" on the dish's admin page. The original web copy stays in the library.

## Banners

| Where | File | Why there |
|---|---|---|
| Home page, after "Customer favourites" (only when the menu has dishes) | `public/brand/banners/a1-family-signature-dishes.webp` | Shows the range at a glance, next to the featured dishes, with a link to the full menu |
| Menu page, after the dish list | `public/brand/banners/a1-family-menu-board-dishes.webp` | The full stall board, for people who know the dishes by their board number |

How they are shown:

- The banners keep their printed text readable: they stay near their native height (358 px) and scroll sideways on narrow screens, instead of shrinking the text away.
- The scroll area can be reached and scrolled with the keyboard.
- Each has a translated caption saying the photos are illustrative and that the menu list is the current one, plus a "View full size" link.
- They load lazily (they're below the fold) and have width and height set, so nothing shifts.
- The text in the artwork is not translated.
- No promotions were added.

Edit to the full banner: the supplied file had a blank white rectangle in its top-right corner, outside the artwork. It was filled with the banner's background colour. Nothing else was changed.

## Menu-board prices (reference only: NOT entered on the website)

The website menu has no prices yet (it shows "Ask at stall"). That was decided when the menu was transcribed, because the earlier photos weren't legible. The two new menu photos do show prices, but:

- they **disagree with each other** (the laminated menu's stickers are higher), and
- it isn't known which outlet or date each applies to.

So no prices were entered. The figures below were **read from the photos by eye and must be checked by the owner** before anyone types them into Admin → Menu (price history is kept automatically).

| Website dish | Printed board (image 28) | Laminated menu (image 30) |
|---|---|---|
| Spring Chicken | $11.00 | $12 |
| Half Spring Chicken | $6.50 | $7 |
| 2 Pcs Chicken Meal | $5.70 | $6.50 |
| 3 Pcs Chicken ("3 PCS MEAL") | $7.80 | $8.50 |
| 5 Pcs Chicken | $12.00 | $13 |
| 10 Pcs Chicken | $24.00 | $25 |
| Chicken Wing (each) | $1.60 | $1.70 |
| Chicken Cutlet | $7.50 | $8 |
| Black Pepper Chicken Chop | $7.50 | $8 |
| Fish & Chips ("FISH & CHIP") | $7.50 | $8 |
| Cod Fish | $8.00 | $8.50 |
| Chicken Cutlet Rice | $7.50 | $8 |
| Crispy Lemon Chicken Rice | $7.50 | $8 |
| Grill Fish Rice | $8.00 | $8.50 |
| Cheese Sausage Rice / Spaghetti | $5.80 | $6.00 / $6.50 |
| Lemon Chicken Spaghetti | $7.50 | $8.50 |
| Sour & Spicy Spaghetti | $7.50 | $8.50 |
| Cod Fish Spaghetti | $8.00 | $9.00 |
| Grill Fish Spaghetti | $8.00 | $9.00 |
| Chicken Burger | $2.50 | $2.70 |
| Fish Burger | $2.50 | $2.70 |
| Egg Burger | $2.50 | $2.70 |
| Beef Burger | $3.00 | $3.20 |
| Black Pepper Chicken Burger | $2.50 | $2.70 |
| Crispy Chicken Burger | $3.50 | $3.70 |
| Crispy Fish Burger | $3.50 | $3.70 |
| French Fries | $2.00 | $2.50 |
| Coleslaw | $2 (S) / $4 (B) | unclear (sticker) |

No clear board line was found for these website dishes, so their names may need checking too:

- **Chicken Chop:** the boards list "Chicken Chop Rice" and "Blk Pepper Chicken Chop".
- **Lamb Chop:** the boards say "Blk Pepper Lamb Shoulder Chop".
- **Sirloin Steak:** the boards say "Ribeye Steak"; the banner says "Blk Pepper Sirloin Steak".

The board names were **not** applied to the website.

## Things not done on purpose

- **No halal wording.** The laminated menu shows a crescent-and-star symbol. Halal status isn't verified, so nothing suggests it.
- **Unconfirmed details left off.** "01-354" and "Manage By: A1 Family Restaurant Bistro" (image 28) aren't confirmed for any outlet, so they aren't used.
- **No promotions, dates or "new" claims** were taken from the artwork.
- **No AI-generated, upscaled or stock images.** The dish photos are used at their supplied resolution.
