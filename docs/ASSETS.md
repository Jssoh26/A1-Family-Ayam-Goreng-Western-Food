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

## Mascot poses (transparent)

The original mascot is the round badge: a chef-hatted chick with a **white oval on its tummy and a big green "A1" over it**. The supplied copy is kept as `assets/source/mascot/original_mascot.jpg` (supplied image 47) and is the reference for how every mascot picture must look. Anywhere the mascot appears, the oval and the "A1" must be there.

**Supplied with the "Website Refinement" brief (15 Dec 2026).** One sheet of sticker poses was used; the rest were not needed.

| Supplied | What it shows | Used? |
|---|---|---|
| Sticker sheet 43 (`assets/source/mascot/mascot-stickers-bag-tray-wink-run.jpg`) | Four poses: with a bag and thumbs-up, **waving with a tray of burger and fries**, winking head with a Singapore flag, running | **Yes**: the waving pose with the tray is the home-page hero mascot (it is the one that shows burgers and Western food) |
| Sheets 42 and 46 (the same picture twice) | Chef with a spatula in a white "A1" apron, thumbs-up, peeking head, running | No. The apron covers the tummy, so the white circle could not be shown |
| Sheet 44 (30 small poses) and sheet 45 (16 cooking poses) | Small stickers, many in aprons | No. Too small to enlarge without going soft, and most hide the tummy |

The unused sheets are not copied into the repository (nothing on the site uses them). Ask for them again if a page needs another pose.

**Not supplied.** The brief also mentioned GIFs of cooking and burgers, and a file called `original_mascot.jpg`. No GIF, burger photograph or cooking clip arrived, and image 47 is the badge described as `original_mascot.jpg`. Nothing was invented to stand in for them: see `docs/MOTION.md` for what the hero uses instead.

| File | Size | What it is |
|---|---|---|
| `public/brand/mascot/a1-family-mascot-serving.webp` | 910 × 1000, real alpha channel, ~95 KB | The waving pose, cut out of its sticker sheet, with the tummy circle and "A1" added. Declared in `src/lib/mascot-assets.ts` with its size so the page can reserve the space |

**How the pose was made** (`node scripts/build-mascot.mjs`, needs `sharp`, which comes with Next.js; add `MASCOT_DEBUG_DIR=<folder>` to also write check pictures on magenta, cream, charcoal and white):

1. **Cut out from the outside in.** The sticker's off-white paper is removed by a flood fill that starts at the picture's border and stops at the black outline. Because it can only reach what is outside the outline, white that belongs to the drawing (the chef's hat, the eye highlights, the tray's rim) is kept. Nothing is removed by colour alone. A small gap under the tray, which the sticker's white border had filled in, is cleared too.
2. **Edge rebuilt, not just cut.** The sticker's white die-cut border and the grey pixels around the outline are replaced by the outline's own near-black with a true alpha ramp, so there is no white or grey halo on any background. A two-pixel grey speck of JPEG noise on one toe was found and removed this way.
3. **Tummy added.** The sticker poses had no circle. The white oval, the green "A1" and their black outlines are lifted by colour from the official logo (the same drawing as `original_mascot.jpg`) and placed on the belly. The pose keeps its own yellow body; only the oval and letters come from the logo.
4. **Scaled to 2×** (the sticker is only about 450 px wide) with a light sharpen, and written as WebP at quality 90 with a full-quality alpha channel.

**Checks** (`tests/unit/mascot-assets.test.ts`, run by `npm test`): the pose is the size the page declares; the outer frame, and the corners of the round badge and icon, are fully see-through; no light pixel hugs the see-through area (a white halo would fail it; the test was tried against a deliberately haloed copy); the white hat is kept; and every mascot picture the site uses (this pose, the round badge, the 400 px logo, the app icon and the Apple touch icon) has the white oval, the green letters and the yellow body on its tummy.

**Existing mascot files, audited.** The round badge, the logo, `icon.png` and `apple-icon.png` already carry the tummy circle and "A1" (measured: white 13–15%, green about 31% of the tummy area in each). `apple-icon.png` and the 400 px logo are opaque on purpose: iOS and social-preview cards do not support transparency. `favicon.ico` is generated from the same artwork.

## Dish photos

**Web copies.** The printed name band was cropped off each photo, because the dish name is shown as text on the website (and translated there). The result was saved as WebP under `public/brand/menu/` with a descriptive name, e.g. `a1-family-chicken-burger.webp`. Next.js then serves AVIF/WebP at the right size for each screen.

**Which dish shows which photo** is stored in the database (`app.menu_item_images`), like any uploaded photo. It is not hardcoded.

**Photo library.** All 24 photos are listed in Admin → Menu → **Photo library** (`src/lib/photo-library.ts`). From there, staff with menu-management permission can attach any of them to any dish.

### Attached automatically (printed name clearly matches a dish on the menu)

Migration `20261214000002_menu_photos.sql` attaches these as the cover photo, marked illustrative. It skips any dish that already has a photo.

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

### Added as new dishes (the other 17 photos)

The owner asked for every dish in the ZIP to be on the website. Migration `20261214000003_dish_catalogue.sql` adds the 17 whose printed name is **not** already a dish on the menu, each with its photo as the cover (illustrative). Nothing else was invented: **no prices, no descriptions**; names are the printed labels written out in full. Each dish is published, marked **needs verification**, and has a review note (Admin → Menu → Flag "Needs verification").

| Printed name | New dish | Category | Review note |
|---|---|---|---|
| AGLIO OLIO | Aglio Olio | Aglio Olio & Carbonara (new) | Not on the menu-board banner: confirm still sold |
| AGLIO OLIO BLACK PEPPER CHICKEN CHOP | Aglio Olio Black Pepper Chicken Chop | Aglio Olio & Carbonara | same |
| AGLIO OLIO CHICKEN CUTLET | Aglio Olio Chicken Cutlet | Aglio Olio & Carbonara | same |
| AGLIO OLIO FISH CUTLET | Aglio Olio Fish Cutlet | Aglio Olio & Carbonara | same |
| AGLIO OLIO COD FISH CUTLET | Aglio Olio Cod Fish Cutlet | Aglio Olio & Carbonara | same |
| AGLIO OLIO LAMB SHOULDER | Aglio Olio Lamb Shoulder | Aglio Olio & Carbonara | same |
| AGLIO OLIO RIBEYE STEAK | Aglio Olio Ribeye Steak | Aglio Olio & Carbonara | same |
| CARBONARA | Carbonara | Aglio Olio & Carbonara | Not on the menu-board banner: confirm still sold |
| CHICKEN SAUSAGES W/EGGS | Chicken Sausages with Eggs | Western Grill & Chops | none |
| CHICKEN CHOP RICE | Chicken Chop Rice | Western Food with Rice / Spaghetti | The website already has "Chicken Chop"; check they are different dishes |
| CHICKEN WINGS RICE | Chicken Wings Rice | Western Food with Rice / Spaghetti | Different from "Chicken Wing (each)" |
| BLACK PEPPER CHICKEN CUTLET RICE | Black Pepper Chicken Cutlet Rice | Western Food with Rice / Spaghetti | none |
| COD FISH CUTLET RICE | Cod Fish Cutlet Rice | Western Food with Rice / Spaghetti | none |
| BURGER + FRENCH FRIES | Burger + French Fries | Burgers | The label doesn't say which burger |
| CHEESE FRIES | Cheese Fries | Side Dishes | none |
| CHICKEN NUGGETS | Chicken Nuggets | Side Dishes | none |
| CHEESE SAUSAGES W/BUN (EACH) | Cheese Sausages with Bun (each) | Side Dishes | Placed under sides because it is sold each; the banner calls it "Cheese Sausages with Egg Bun" |

No duplicates were created: the 7 photos above matched existing dishes, and the 17 here have no existing dish with the same name. **Photo-to-dish map:** all 24 photos are accounted for (7 on existing dishes + 17 on new dishes); `PHOTO_LIBRARY` in `src/lib/photo-library.ts` records each file's dish (`suggestedSlug`) and a unit test checks that every photo, dish and migration row agree. There are no unidentifiable or duplicate photos in the ZIP.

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
