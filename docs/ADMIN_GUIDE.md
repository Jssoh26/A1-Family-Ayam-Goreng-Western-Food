# Admin guide

For the owner and staff of A1 Family Ayam Goreng & Western Food. The admin is at **`/admin`** on the website.

## Signing in

1. An administrator creates your account (there is no public sign-up). You receive either a one-time **invite link** or a **temporary password**. Neither should be sent in a public channel.
2. **Administrators** must set up two-factor authentication on first sign-in. Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, …), then tap the link on the set-up page on your phone or type the setup key, and enter the 6-digit code.
3. **Save the 8 recovery codes** that appear. Each works once if you lose your phone, and they are shown only once.
4. If you signed in with a temporary password, you will then choose your own: at least 12 characters, mixing 3 of upper case, lower case, numbers and symbols. A long passphrase works well.

Sessions end after 30 minutes of inactivity, or 12 hours at most. **Account → Sign out other sessions** signs out every other device. After 5 wrong passwords the account is locked for 15 minutes, and longer if it continues.

Forgot your password? Use "Forgot password" on the sign-in page. If email isn't configured, ask an administrator for a reset link (**Users → the user → Send reset link**).

## Roles

| Role | Can do |
|---|---|
| **Admin** | Everything, including finance figures, users, settings, audit log, approving AI imports, menu prices and costs, promotions, content |
| **Staff** | Dashboard (sales counts, no profit figures), record sales and expenses, upload receipts, view the menu, redeem vouchers, read enquiries |
| **User** | No admin access (reserved for future customer features) |

The exact permission matrix is shown on **Users & roles**. Permissions are enforced on the server, so hiding a button is never the only protection.

## Dashboard and financial definitions

Pick a period: today, yesterday, this or last week, this or last month, this or last year, lifetime, or a custom range. You can also filter by outlet. Figures are compared with the previous period of equal length. All times are Singapore time.

| Figure | Definition |
|---|---|
| **Revenue** | Completed sales after discounts, **excluding GST collected**, plus signed adjustments (refunds are negative). Voided sales are excluded. |
| **Transactions / Average transaction value** | Count of completed sales / sales after discounts ÷ count |
| **COGS** | *Item-cost method (default):* the unit cost recorded on each sale line at the time of sale. *Purchases method:* direct-cost expenses (ingredients, packaging) in the period. Choose under **Settings**. |
| **Gross profit** | Revenue − COGS |
| **Operating expenses** | Expenses in *operating* categories (rent, utilities, wages, …) |
| **Net profit** | Gross profit − operating expenses |
| **Gross / net margin** | Profit ÷ Revenue × 100 |
| Capital purchases | Shown separately and **not** deducted from profit |

The dashboard also avoids misleading numbers:

- **"Incomplete data"** appears instead of COGS and profit when any sale in the period has an item without a cost. Enter item costs under **Menu** to fix this. Margins are blank when revenue is zero.
- **No double counting.** Under the item-cost method, ingredient purchases are listed separately and are not added to COGS.

## Sales

- **Record a sale:** **Sales → Record a sale**. Choose the outlet and time, then add items (menu items fill in the current price and can be overridden), any discount, and GST if applicable. The server recalculates every total.
- Each sale gets a unique number (`S-000123`). Each line keeps **the price and cost at that moment**, so later menu changes never rewrite history.
- **Mistakes:** open the sale and choose **Correct this sale**. This records a new sale and voids the original. The original is kept, with a link both ways. You can also **Void this sale** (a reason is required) or add a **Refund or adjustment**. Refunds cannot exceed the sale.
- **Export:** CSV or Excel from the Sales list (admins with export permission). Exports are logged.

## Expenses

- **Record an expense:** **Expenses → Record expense**. Enter the category, supplier, amount (incl. GST), GST portion, date and payment method, and optionally attach a receipt photo or PDF.
- **Categories:** each has a type, which decides how it affects profit:
  - **Direct cost**: ingredients and packaging.
  - **Operating**: reduces net profit.
  - **Capital**: equipment; excluded from profit.

  Add your own under **Expenses → Categories & suppliers**.
- **Possible duplicates:** a likely duplicate is flagged. That means one with the same amount on the same day, and either the same supplier or the same reference number. Tick "Record anyway" only if it is genuinely separate.
- **Changing an expense:** expenses can be voided but not deleted. Non-financial details (description, category, supplier, reference, notes) can be edited, and changes are logged.

## Receipts and AI import

1. **Receipts & AI import → Choose files** to upload a photo or PDF (JPEG, PNG, WebP or PDF; up to 10 MB by default). Files are stored privately.
2. With **Read with AI after upload** ticked (or **Read again with AI** on a document), the document is sent to Claude on the server, which returns the date, items, totals and payment method, with confidence scores.
3. On the review screen, the system shows **warnings** (totals that don't add up, low confidence, future dates, possible duplicates) next to the original image. **Check and correct every field.**
4. **Approve & create sale** or **Approve & create expense**, or **Reject document**. Nothing becomes a financial record until a person approves it. Every attempt and decision is kept in the document's history.

Notes:

- The AI never invents cost prices. When a receipt shows no cost, the menu's recorded cost at that time is used, if there is one.
- Text in a document that tries to give instructions is ignored and shown as a warning.
- An admin can switch AI reading off under **Settings**. Manual entry always works. The feature needs `ANTHROPIC_API_KEY` to be configured.

## Menu

- **Add or edit an item:** name, category, description, price (leave blank to show "Ask at stall"), promo price, tags, availability, status (draft, published or archived). There is a preview before you save.
- **Price changes** ask for a reason, are recorded in the item's price history with your name, and **never affect past sales**.
- **Costs** (admins) are kept in their own history and drive the COGS and profit figures.
- **Photos** (on a dish's page, panel "Photos"):
  - **Add a photo:** choose a JPG, PNG or WebP (up to 4 MB). A preview appears straight away, with a warning if the file is wrong or too small. Write the alt text (what the photo shows, for blind visitors). Tick "This is a real photo of our dish" only when it is; otherwise the website labels it "Illustrative photo". Never upload AI-generated pictures as if they were real food.
  - **Make cover:** the website shows the cover photo.
  - **Edit details:** change the alt text or the real/illustrative label.
  - **Replace file:** upload a better copy. The old photo stays until the new one has uploaded, and the alt text and cover stay the same.
  - **Remove:** takes the photo off the dish. If it was the cover, the next photo becomes the cover.
  - Changes show on the website within a few seconds. Changes made directly in the database take up to 5 minutes.
- **Photo library** (Menu → **Photo library**): the 24 dish photos supplied in Dec 2026, taken from the stall's menu boards (which say "for illustration purposes only").
  - All 24 are already on dishes (7 on existing dishes, 17 on new dishes added from the owner's photo ZIP, flagged "needs verification").
  - To use one, open **Add to a dish**, choose the dish, check the alt text and click **Add photo to dish**. You can also reach it from a dish's page with **Choose from photo library**.
  - Library photos are small (312 px wide). Replace them with sharper or real photos whenever you can.
  - See `docs/ASSETS.md` for the full list and which dishes still need photos.
- **Popularity** (top of Menu): how often website visitors opened each dish.
  - A **dish open** is a visitor (who allowed analytics) opening a dish's page. Re-opening the same dish in the same visit within 30 minutes, signed-in staff and bots are not counted. **Visits** counts different browser visits, so one keen visitor can be told apart from broad interest. Opens show interest, not sales.
  - Use **Popularity period** (Today, Last 7 days, Last 30 days, Last 90 days, All time, or a Custom range in Singapore dates), **Main / side**, **Category** and the search box. Click **Opens** (or "Most opened / Least opened") to sort. The table shows opens, visits, a ▲/▼ change against the previous period of the same length, the dish's rank among main dishes or side dishes, and the last time it was opened.
  - Two charts show the top 10 main dishes and the top 10 side dishes separately, and a line chart shows opens over time for the current filters. Open a dish to see its own opens (7 days, 30 days, all time), rank and daily trend.
  - **Homepage "Our Most Popular Dishes":** the six most-opened *main* dishes of the last 30 days, shown automatically. A dish needs at least 3 opens from at least 2 different visits, and must be published and available. Empty places are filled with **Chef's Picks** (dishes with "Chef's Pick" ticked) and labelled so. Nothing is typed in by hand and counts cannot be edited. Changes appear within about 10 minutes.
  - **Side dishes** (Menu → Categories → set **Kind of food** = Side dishes and tick "List the most-viewed dishes first") are ranked only against each other on the website menu. Dishes without enough visits follow in your display order, so every dish stays listed.
  - Ties go to more visits, then the most recent open.
- **New dishes from the photo ZIP** are marked "needs verification" and have no price. Open each one (filter **Flag → Needs verification**), read the review note, then fix the name, add the real price and description, and untick "Needs owner verification".
- **Menu transcription:** the 31 items were transcribed from the menu-board photos. They have **no prices** and are flagged "needs verification". Please check each name and enter the real price and cost.

## Outlets

Two outlets are shown on the website, with the addresses and hours you confirmed in December 2026:

- Blk 477 Tampines Street 43 #01-192
- 325 Ubi Avenue 1 #01-705

One older address is saved as **pending verification** and is **not shown on the website**: Blk 406 Tampines St 41, Everyday Come Coffeeshop #01-06.

To show another outlet: open it, confirm or correct the details and opening hours, add the Google Maps link, tick **"Owner has confirmed these details"**, and set it to **Active**.

## Promotions

- **Types:** percentage, fixed amount, free item, minimum spend, outlet-specific, item-specific, limited time.
- **Codes:** generate a code (duplicates are blocked), set the start and end, the total and per-customer limits, eligible outlets and items, and the terms.
- **Lifecycle:** **Activate**, **Pause**, **Resume**, **End**, **Duplicate** or **Archive**. A promotion can't be activated once its end date has passed.
- **Redeem at the stall:** **Promotions → Redeem**. Enter the code, outlet and bill amount, plus the customer's phone if the promotion has per-customer limits (only a one-way fingerprint of the number is stored). Click **Check**, then **Confirm**. Limits are re-checked at the moment of confirmation, so a code can't be over-used even by two staff at once.
- **Reverse** a mistaken redemption from the promotion's page.

## Website content

- **Content & story:** edit home page, story and notice texts as a **draft**, **preview**, then **publish**. Every publish is a version, and you can **revert** to any earlier one (this creates a new version).
- **Timeline:** entries need to be marked *verified* before they can be published. Don't add facts you can't verify.
- **As featured in / Social:** press links and selected Instagram/Facebook post links (linked, not copied).
- **Reviews:** add only genuine reviews.
  - Google, Facebook and Instagram reviews need the link to the original.
  - Direct testimonials need a note of how permission to publish was obtained.
  - A review must be marked verified before it can be published.
  - Never write or edit a review's words.
- **Translations** (Content & story → **Translations**): the website is available in English, 中文, Bahasa Melayu and தமிழ். Fixed text (menus, buttons) is translated already. Text you write in the admin (home page, story, notices, categories, dish descriptions, timeline, promotions) needs its own translation:
  1. Open an item, pick the language tab, type the translation next to the English, and click **Save draft** (not public) or **Publish**.
  2. **Suggest with AI** (if the Claude key is set up) fills in drafts marked "AI". Have a fluent speaker check them. An unedited AI draft can't be published until "Checked by a fluent speaker" is ticked.
  3. If someone later changes the English, the translation is marked **English changed** and the website shows English until the translation is updated and published again.
  4. **Unpublish** puts the website back to English for that item; your text is kept as a draft.
  - Dish names, prices, addresses and promotion codes are never translated. Promotion terms, the Privacy Policy and the Terms stay in English.
- **Enquiries:** contact-form messages. Opening one is logged, because it contains personal data. Set the status as you handle it: an enquiry is deleted automatically 2 years after its status was last updated. When someone asks to see, correct or delete their data, or if data may have leaked, follow `docs/PRIVACY_GUIDE.md`.

## Finding your way around (sidebar)

- The left sidebar is grouped: **Overview**, **Money**, **Menu & food**, **Business**, **Website** and **System**. Click a group to open or close it; the page you are on keeps its group open and highlighted.
- On a computer (and a tablet held sideways, 1024 px wide or more) the button at the top of the sidebar, under the logo, switches between **Keep sidebar open** (full labels; the page narrows to make room) and **Collapse sidebar** (a narrow icon strip; the page gets the full width). The choice is remembered in this browser.
- While it is collapsed: with a mouse, resting on the strip opens it over the page and moving away closes it again; with the keyboard, tabbing into it opens it; on a touch screen, tap a group icon to open it, then tap a page (it closes after you choose, or when you tap elsewhere or press Esc). The current page's group icon stays highlighted in yellow.
- On a phone or a tablet held upright, tap **Menu** at the top to open the sidebar as a drawer; it closes when you choose a page, tap outside it or press Esc.
- You only see the links your role is allowed to use. Hiding a link is a convenience: the server checks permission on every page and action regardless.

## Users, audit log, security

- **Users & roles** (admins):
  - **Create a user** with an invite link (preferred) or a temporary password, and choose the role.
  - From a user's page you can send a reset link, reset their MFA, sign them out everywhere, unlock them or disable them.
  - You can't change your own role, and the last admin can't be removed.
- **Audit log:** every sign-in, change, approval, export and denied attempt, with filters and CSV export. Entries can't be edited or deleted by anyone through the app.
- **Security overview:** a checklist of security settings plus recent failed sign-ins and denied access.
- **Settings:** business details, contact details, social links, COGS method, GST registration, the MFA requirement, AI on/off, upload limits and document retention.

## Customer analytics

- Analytics only start counting after a visitor **allows** them in the consent banner, and they are anonymous.
- "Item clicks" and "directions clicks" show **interest**, not purchases.
- Experiments (A/B tests) can be drafted, but they are **not yet shown to visitors**. This is a foundation for later.
