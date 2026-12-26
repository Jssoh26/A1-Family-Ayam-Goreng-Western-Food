# A1 Family website: handover

> **Read this first, before any work, and keep it updated while you work.** It is a permanent requirement from the owner.
> Add to it; never replace useful notes with a general summary, and never remove a failed attempt from section 5.
> The detailed history of earlier rounds is in [`PROJECT_LOG.md`](PROJECT_LOG.md). How movement works is in [`docs/MOTION.md`](docs/MOTION.md). Security is in [`SECURITY.md`](SECURITY.md).
>
> This repository is **public**. Never write passwords, keys, private addresses, personal details or step-by-step security weaknesses in this file.

## 1. Project overview

| | |
|---|---|
| **Name** | A1 Family Ayam Goreng & Western Food: website and admin platform |
| **Purpose** | Show customers the menu, outlets, story and promotions of a Singapore coffeeshop Western food stall, and give the owner one private place to run the menu, sales, expenses, documents, content and enquiries |
| **Live site** | https://a1-family.vercel.app |
| **Status** | Round 6 (this document's first entry) was released to the live site on 26 December 2026, Singapore time, with the owner's go-ahead: `main` moved forward from `194634c`. No SQL and no new environment variable were needed. The live site was checked right after (section 12). One small correction for narrow phones followed on 27 December, also with the owner's go-ahead (section 5, 26 Dec; section 12). Notes written after a release stay on the branch `claude/premium-motion-3d-policies` until the next one |

**Architecture.** One Next.js 16 app (App Router, React 19, TypeScript, Tailwind CSS 4) serves both the public site and `/admin`. Browsers never talk to the database: every read and write goes through server code that connects to PostgreSQL (Supabase) as a restricted role with row-level security. Vercel hosts it and publishes the `main` branch automatically.

**Integrations**

| Service | Used for | Where |
|---|---|---|
| Supabase | PostgreSQL database, private file storage | Server only |
| Vercel | Hosting, daily scheduled jobs (`vercel.json`) | |
| OneMap (Singapore Land Authority) | Map pictures on the outlets map | Visitor's browser |
| Instagram (Meta) | Official post viewer on the home page; optional official sync | Visitor's browser and server |
| Google Maps, GrabFood, Facebook | Links only | |
| Anthropic API | Admin only: reading uploaded receipts and menu files, drafting translations. A person always approves the result | Server only |
| Email provider (Resend), Cloudflare Turnstile | Optional: enquiry notice to the owner, spam check | Server; Turnstile also in the browser when switched on |

**Languages:** English, Chinese, Malay, Tamil. Legal pages stay in English.

**Releasing.** Work happens on a feature branch. The owner approves each release; only then is `main` moved forward. If a release needs a database change, the owner first runs the SQL file in the Supabase SQL Editor. The owner is not a programmer: give plain, numbered steps.

## 2. Original goals

The owner's brief for this round, "Visual enhancement, 3D experience, application policies and project handover":

1. **Keep what works.** No needless rewrites, no lost features, no changed brand identity, no placeholders, no unnecessary packages or paid services, no claim that something is done unless it was built and tested.
2. **Study five supplied videos** and use only what suits this brand (section 7).
3. **Improve the look** without a redesign: hierarchy, spacing, alignment, a stronger first screen, consistent sections, purposeful small interactions.
4. **Motion and 3D on by default** for every visitor, with good-looking controls in the footer to turn them off. If no good place exists for the controls, they go, and motion stays on. The choice is remembered and the same on every page. Respect a device's own "reduce motion" setting with a calmer version. 3D must add something, load late, never block the first screen, and fall back gracefully.
5. **Work well at every size**, from small phones to large desktops, each designed on purpose.
6. **Privacy and policies for Singapore**, based on what the site really does. Separate legal duties from good practice and from matters for a lawyer. No invented legal requirements.
7. **Test everything** and report honestly.
8. **Keep this file** as the permanent handover.

## 3. Work completed

### Round 6 (from 24 December 2026)

| Date | What | Files | Tested |
|---|---|---|---|
| 25 Dec | Whole project inspected, baseline checks run, live and local pages photographed at seven screen sizes, five videos studied with sound, Singapore privacy rules looked up | none changed | Baseline results in section 9 |
| 25 Dec | This handover file created | `handover.md` | |
| 25 Dec | **One "Motion & 3D" setting for the whole site, on by default.** `data-motion` on `<html>` is the single answer; a tiny script sets it before the first paint; the visitor's own choice wins, otherwise the device's "reduce motion" setting is respected. All six places that used to ask the device on their own now read it, and so does the stylesheet. Works on every page and language, after a reload, in other open tabs, and in the admin | `src/lib/motion-pref.ts` (new), `src/app/layout.tsx`, `src/app/globals.css`, `CursorFollower`, `Parallax`, `Reveal`, `JourneyTimeline`, `OutletMap`, `src/lib/page-scroll.ts` | Yes: 24 new browser tests, 6 new unit tests |
| 25 Dec | **Footer rebuilt around the switch.** Phones and upright tablets: the brand on top, the two link columns side by side (about 500 px shorter on a phone). From 1024 px three columns. Last bar: the legal line on one side, the switch and "Back to top" on the other. The motto breaks between its sentences; the languages no longer have "/" signs that could start a line; the home page's section dots leave when the footer arrives | `SiteFooter`, `MotionSwitch` (new), `Sentences` (new), `LanguageSelector`, `HomeScrollUI`, `Icons`, the four message files | Yes: layout checked at six widths in English, Malay and Tamil |
| 25 Dec | **The analytics notice no longer covers the end of the footer.** Its height is measured and the footer keeps that much room free while it is open; keyboard focus is scrolled clear of it too | `ConsentBanner`, `globals.css` (`--notice-h`) | Yes: phone and laptop |
| 25 Dec | **Layout: everything shares two edges.** Header, content and footer line up at every width (`.site-wrap`: up to 73rem of content, 80rem on big screens). Inner pages open the same way, empty lists look the same. The home page lost two screenfuls of empty space (Heritage, Reviews), dark bands end like a stall's awning, the first phone screen holds the whole message and both buttons. Dishes stand two to a row on phones; dishes without a photo show an empty plate, and Chef's Picks with a photo come first. "Show both outlets" sits on the map and a map notice no longer covers the zoom buttons | `globals.css` (`.site-wrap`, `.awning-above`, `.hero-stage-box`), `PageHeader` (new), `EmptyState` (new), `SectionHeading`, `Sentences` (`WholeWords`), `FoodImage`, `SiteHeader`, `GrabFoodCta`, `MenuBrowser`, `OutletMap`, `OutletCard`, `LegalPage`, all public pages | Yes: 212 browser tests around it, pictures at nine sizes, Tamil and English |
| 25 Dec | **The hero burger is a real 3D object.** The drawing builds itself as before; about half a second after it has finished, the same burger takes over in 3D without a visible change, opens and turns once, looks towards the mouse, comes apart as the page is scrolled and makes a quarter turn with each hop. Same six layers, same colours, same line. It is also larger than before (45 % of the picture instead of 38 %) | `HeroBurger` (new: decides whether and when), `burger3d/` (new: `geometry` shapes, `toon` paint, `Burger` layers, `BurgerScene` movement), `src/lib/webgl.ts` (new), `src/lib/gsap.ts` (new), `HeroKitchen`, `globals.css` (`.kb-box`, `.kb-3d`) | Yes: 12 new browser tests that read the real pixels, 18 new unit tests |
| 25 Dec | **Things lean towards the mouse.** Dish cards turn their face to the pointer (up to 5 degrees, real depth), the four main buttons lean up to 9 px, and a warm lamp travels with the mouse over the dark Our Journey band. Mouse only, off with motion, no download: `CursorFollower` hands the numbers to the stylesheet, whose transitions do the smoothing. The cursor ring now moves at the same pace on 60 and 144 Hz screens. Related dishes got the same card behaviour as the menu | `src/lib/pointer-effects.ts` (new), `CursorFollower`, `globals.css` (`.card-cell`, `.card-lift`, `[data-magnet]`, `.lamp`), `MenuBrowser`, `GrabFoodCta`, home and dish pages | Yes: 6 browser tests, 7 unit tests |
| 25 Dec | **The outline of the next page is there at once**, instead of a spinner on white. Dark pages stay dark while they load. Found on the way: from the menu to a dish nothing happened on screen until the dish had arrived (2.6 s with a slow answer, also before this round); it now reacts in 0.2 s or less | `PageSkeleton` (new), `[lang]/loading.tsx`, `[lang]/menu/loading.tsx` (new) | Yes: 3 browser tests with slowed answers |
| 25 Dec | **The contact form helps while it is filled in.** A slip is explained beside its field when the visitor leaves it or presses Send, and the note goes away the moment it is right; finished fields get a small tick; Singapore numbers are grouped (+65 9123 4567). Screen readers hear the same. The server still checks everything and alone decides | `src/lib/contact-fields.ts` (new), `ContactForm`, four message files (`contact.hint`) | Yes: 6 browser tests (the first that really send an enquiry), 9 unit tests that compare the form's checks with the server's |
| 25 Dec | **Personal data is deleted when the policy says so.** Before, only closed enquiries were ever deleted, and counted from the wrong day. Now every enquiry goes 2 years after its last update, the scrambled phone number on a voucher goes 12 months after the promotion (it was kept for ever), and one rule that fails no longer stops the others. All periods live in one file, and the policy prints them from there | `src/lib/retention.ts` (new), `/api/cron/maintenance` | Yes: 3 database tests, 1 browser test that calls the real job |
| 25 Dec | **The visitor's answer about statistics can be changed at any time**, in the Privacy Policy under "Your choices". "Allow" and "No thanks" now look the same. A no also erases the tab's random number | `AnalyticsChoice` (new), `ConsentBanner`, `analytics.ts`, `src/lib/browser-storage.ts` (new) | Yes: 6 browser tests |
| 25 Dec | **Privacy Policy, Terms and Notices rewritten around what the site really does**, with a list of contents beside the text (folded up on phones) and an address for every section. New: everything the browser remembers, by name; every outside company, by name; data outside Singapore; children; complaints; orders and refunds; what not to do with the site | `LegalPage`, the three pages, four message files | Yes: 4 browser tests, 8 unit tests that compare the policy with the code |
| 25 Dec | **A guide for the owner and staff**: who must be named, what to do when someone asks for their data, what to do if data may have leaked, what to plan before adding accounts, orders or newsletters | `docs/PRIVACY_GUIDE.md` (new) | Read against the admin's real buttons |
| 25 Dec | Admin: Security overview reminds the owner until a public e-mail address is set; the enquiries page states the real deletion rule; the sign-in page links to the Privacy Policy; badges no longer stretch. The browser rule that allowed Google's font servers is gone (the fonts have always come from our own site) | `security`, `enquiries`, `settings` pages, `(auth)/layout`, `src/proxy.ts` | Yes: admin and security browser tests, looked at in pictures |
| 25 Dec | **The first screen is complete on real phones.** Picture, headline, text and both buttons fit the height the browser really leaves (664 px on an iPhone 12 to 16, 640 px on a small Galaxy). The picture gives way first; at 360 px the two buttons now share a row | hero in `[lang]/page.tsx`, `.hero-stage-box` in `globals.css`, `PageSkeleton` | Yes: `layout.spec.ts`, 4 phones, 4 languages |
| 25 Dec | **The question about statistics no longer covers the welcome.** On a phone it hid the headline and both buttons from every first-time visitor. On the home page it now waits until they scroll on; on other pages it comes at once. Its two answers share one row in equal halves on phones | `ConsentBanner` | Yes: 5 browser tests |
| 25 Dec | Outlet map: a button pressed while the map is still zooming is carried out afterwards; before, it was lost | `OutletMap` | Yes: 1 browser test, repeated 4 times |
| 25 Dec | **Texts that have no translation yet are marked as English** on Chinese, Malay and Tamil pages (motto, story, notices, hero), so a screen reader says them in English and they keep English spacing and italics | `englishLang()` in `localize.ts`, `globals.css` | Yes: 1 browser test |
| 25 Dec | **Accessibility check of every public page and 17 admin pages** (axe-core 4.14, laptop and phone size), and the contrast of all public text measured against the real pixels behind it. Fixed: small red text and small red labels use a deeper tone of the same red (`chili-deep`, 4.6:1 or better on every light background; it was 3.0 to 4.3), the pins' green is a touch deeper, the language button and the voucher button are named after what they show, admin tables can be scrolled with the arrow keys and have names, an empty table heading and two short links in the admin | `globals.css` (token), `SectionHeading` and others, `OutletStatus`, `LanguageSelector`, `CopyCode`, `admin/Page.tsx`, `DataTable`, `Charts`, `PopularityPanel` | Yes: both checks repeated with 0 findings; 17 unit tests (`contrast.test.ts`) |
| 25 Dec | Narrow phones (320 to 380 px): the small "new tab" arrow stays with the last word of its link, and the motto in the footer keeps to two lines | `ExternalLabel` in `Icons.tsx`, `SiteFooter`, `JourneyTimeline` | Yes: 1 browser test |
| 25 Dec | **The site can be read without JavaScript**, and the contact form can be sent. Before, such a visitor saw the loading outline for ever (known since an earlier round) | `WITHOUT_SCRIPT` in `app/layout.tsx`, `@layer no-script` in `globals.css` | Yes: 6 browser tests |
| 25 Dec | **The 3D burger no longer holds up a phone.** Its graphics programs are made in the background before the first frame (before, the page stood still until they were done), and it stops drawing the moment it has left the screen. Found while comparing the speed of the final build with the live site | `burger3d/BurgerScene.tsx` | Yes: 2 browser tests that fail on the code before; numbers in section 9 |
| 25 Dec | **The Instagram post no longer pushes the page when it arrives** (older than this round). The room kept for it was a fixed guess; it is now 1.25 × the width + 208 px, which was exact for the one post the site features (a Reel) at six widths. A post of another shape was not measured and may still push the page by the difference | `InstagramEmbed` (the four guesses in `InstagramFeed` and `InstagramPost` are gone) | Yes: 1 browser test that fails on the code before; page shift while scrolling on a slow phone 0, on the live site 0.05 to 0.15 |
| 25 Dec | Tests for the shared page edges: logo, page title and footer start on one line, and the menu button and "Back to top" end on one line | `tests/e2e/layout.spec.ts` (new) | 5 widths, 6 pages each |

Earlier rounds (all live): see `PROJECT_LOG.md`. The last one, the admin sidebar (commit `194634c`), was released on 21 December 2026.

## 4. Work in progress

### Plan for round 6

**What must not change:** the logo artwork, mascot, colours, typefaces, page addresses, menu data and its admin editing, the four languages, the consent rules, admin sign-in and permissions, the audit log, the money records, the Journey timeline, the hero drawing's build-up animation, and the search-engine setup.

| Step | What | State |
|---|---|---|
| 1 | One shared "Motion & 3D" setting, on by default, remembered in the browser, applied before the page is first painted. Every animation check reads it | **done** |
| 2 | Footer rebuilt around it: balanced columns, clean language list, the switch in the bottom bar, back to top | **done** |
| 3 | One page width for header, content and footer; remove large empty bands; phone hero with both buttons on the first screen; calmer Journey heading gap; consistent page headers; better empty states | **done** |
| 4 | The hero's drawn burger becomes a real 3D burger in the same cartoon style: it turns towards the pointer and opens as you scroll | **done** |
| 5 | Small interactions: tilting dish cards, magnetic main buttons, warm light on the Journey band, page skeletons, help while filling in the contact form | **done** |
| 6 | Privacy: enquiry clean-up that matches the policy, a control to change the analytics choice, updated policy pages | **done** |
| 7 | Full test run, pictures at every size, documents finished | **done** (results in section 9) |

Nothing is half finished. What is left needs the owner (sections 10 and 11).

### Risks found before starting, and how they are handled

| Risk | How it is handled |
|---|---|
| 3D libraries are large (three.js alone is several times the size of a normal page's code) | Loaded only on the home page, only after the page is usable, only while the hero is on screen. Never on data-saver connections or without 3D support |
| A 3D scene that redraws all the time drains phone batteries | It draws a frame only when something in it moves. A test counts frames while the page is still |
| Six separate places in the code check "reduce motion" on their own | They all read one shared setting instead |
| Two animation systems moving the same element fight each other | One owner per element. GSAP drives only new pointer effects and the 3D scene. Scrolling keeps the site's single shared listener; ScrollTrigger is not used |
| The strict security policy blocks files from other sites | The 3D models are built in code; nothing is fetched from elsewhere |

## 5. Failed attempts and issues

| Date | What | Outcome |
|---|---|---|
| 26 Dec | First check of the live site after the release: in the test browser some pages came without style or with buttons that did not react | Not the site. Vercel's protection against bots refused some of its files to the build computer (status 403, header `x-vercel-mitigated: challenge`). It began when I started five browsers at once, and single visits were still refused seven minutes later; after fourteen they were not, and the check then passed 85 of 85. Two of my explanations were wrong: "only because of too many at once" (single visits were refused too) and "this computer is refused everywhere" (a page of Vercel's own documentation came through whole). What settled it: fetched from another network, 13 pages, the health answer and two of the very files refused here came normally; and in the checks of 15 and 21 December, one browser at a time, nothing was refused here. The old check script also counted refused files of our own site as "someone else's", which hid the cause for a while; corrected. How to do it properly is in section 9, "After a release" |
| 26 Dec | The words "Allow anonymous analytics" stood 3 px out of their button, above and below, on phones 320 px wide (English, Malay, Tamil) and 360 px wide (Tamil). Pressing it worked. Seen only in the pictures of the live site: all 85 checks had passed | My own mistake in this round. The button grows with its words on narrow screens (`max-sm:h-auto`), but the shared style for small buttons fixes the height on touch screens (`pointer-coarse:h-11`) and comes later in the stylesheet, so it won. The test did use a touch phone, but asked only whether the words were too **wide**. Corrected in `ConsentBanner.tsx` (`max-sm:pointer-coarse:h-auto`); the test now looks at all four sides and fails with the old code. A sweep over every button of 10 public pages in four languages (320, 360, 390, 768 and 1366 px) and of 33 admin pages (320, 390, 768 and 1366 px) found no other. All tests repeated with the correction: 350 of 350 in the browser, 309 of 309 unit, 33 of 33 with the database. Released on 27 December. **Lesson:** open the pictures; a list of passed checks only answers the questions somebody thought of |
| 25 Dec | First version of the switch's tests: 3 of 22 failed | Two were real findings (the analytics notice covered the switch; admin pages carry the public-site attributes), one was a test that did not wait for an entrance already under way. The first is fixed, the second is recorded in section 10, the third was corrected in the test |
| 25 Dec | Layout step, browser tests: 1 of 212 failed (a block near the bottom edge of the first screen) | The test moved the block with one fixed margin, which does not work inside the vertically centred column it now stands in. The test now closes in on the position; the site was right |
| 25 Dec | 3D burger, first try: the quarter turn never happened | The script listened below the element that sends the "bounce repeats" event. Fixed, and a test now waits for a real hop |
| 25 Dec | 3D burger, first try: its download started while the drawing was still building itself, which could make the drawing stutter on slow phones | It now waits until the drawing has finished, and builds its shapes in small steps |
| 25 Dec | 3D burger, tests: three of the first twelve failed | The tests took the short pause before the greeting for the burger being at rest. Corrected in the tests |
| 25 Dec | "Both hero buttons fit the first screen" was checked at 390×844 | That is the phone's full height. With Safari's bars, 664 px are left, and the main button was cut in half. Check phones at the height the browser leaves: 390×664, 360×640, 430×739, 412×785. On the two smallest screens (375×548, 320×568) the button still needs a short scroll; the headline and picture are there |
| 25 Dec | Final full run, first pass: 4 of 347 browser tests failed (one of them only when it ran a second time). All four were faults of the tests; the site was right in each case | (1) "A main button still goes where it says": the test aimed while the button's entrance was still waiting its turn on a busy computer, 24 px too low; 8 of 40 clicks missed. It now waits for the entrance. (2) "The page keeps its place" when motion is switched off: first explanation (the page was still gliding) was only half of it, the corrected test failed 16 times out of 16. The question about statistics arrives with the first scroll and the footer makes room for it. The test now answers the question first. (3) "The notice never covers the footer" measured the loading outline instead of the page. (4) "The burger looks towards the mouse" failed every second time even alone: the helper that waits for "at rest" looked twice within one frame. After the corrections each was repeated 8 to 24 times under load without a failure |
| 25 Dec | On a phone slowed four times the 3D burger seemed to block the page for half a second, waiting for its graphics programs | Two wrong explanations in a row. First: "it is the graphics programs". They were only a part; looking for it did show two real things, both fixed (the programs were asked for before they were ready, and the burger went on drawing after it had left the screen). Then: "most of it is this test computer copying finished frames by hand, because it has no graphics chip". That is true of the time spent *waiting for the graphics* (400 of 460 ms), but not of the time in which the page cannot answer. Traced again on the final build, four visits: copying is at most 27 % of that, other waiting for the graphics at most 14 %, and the rest, about 60 %, is loading and starting the 3D code. A slow phone has to do that too |
| 25 Dec | `compileAsync` of three.js wrote "extension not supported" into the visitor's console on browsers that cannot tell when a program is ready | Harmless, so it is filtered like the message about its clock (`NOT_FOR_VISITORS`). Everything else three.js says still gets through |
| 25 Dec | First version of the no-JavaScript styles did nothing | Tailwind hides `[hidden]` with `!important` inside a layer, and among important rules the EARLIEST layer wins, even over rules outside any layer. The new rules sit in `@layer no-script`, declared before Tailwind |
| 25 Dec | Test "a message can still be sent" (without JavaScript) hung, then failed when two copies ran at once | Two faults in the test, none in the form: Playwright cannot follow a smooth scroll with scripts off (the window is now tall enough), and its clean-up deleted the other copy's message (it now deletes only its own) |
| 25 Dec | Test of "Show both outlets" failed | A real fault, found by a fast click: Leaflet ignores a new view during its quarter-second zoom. `show()` in `OutletMap` now keeps the last request |
| 25 Dec | Tailwind: `max-sm:px-5` won over `max-[389px]:px-4` | Tailwind can only sort breakpoints with the same unit. Use rem: `max-[24.35rem]:` |
| 25 Dec | Reading the code against the old Privacy Policy | Seven differences, all older than this round, all fixed: enquiries were not deleted as promised; voucher codes of phone numbers were kept for ever and not mentioned; the scrambled internet address stored with an enquiry, the one used to limit statistics, and the full address kept with staff sign-in attempts were not mentioned; the map was said to be on the Outlets page only (it is on the home page too); and the only way to change the statistics answer was to clear the browser |
| 25 Dec | The settings page says a public e-mail address is "shown once marked verified" | Not true, and never was: it shows as soon as it is saved. The wording was corrected, not the behaviour |
| 25 Dec | Privacy browser tests: one failed on laptops at first | The test looked before the page had finished gliding upwards. It now waits for the final position |
| 25 Dec | Small interactions, first version: two flaws found by reading the code again | The outline's fade-in would have made its faint blocks solid for a moment; and a note appearing under a field while "Send" is being pressed would have pushed the button away and lost the press. Both fixed; the second has a test that presses slowly |
| 25 Dec | Small interactions, tests: three of 15 failed twice | First explanation (the page was still settling) was wrong. Measuring showed the pointer had been aimed at the empty corner beside a rounded button and at things below the visible screen. The tests now bring things into view first; the site needed no change |
| 25 Dec | The ready-made `<Canvas>` of `@react-three/fiber` | Works, but pulls in all of three.js: 245 KB compressed instead of 186 KB. The scene is mounted with `createRoot` instead, and only the parts it uses are registered |
| 25 Dec | Opening Singapore Statutes Online and the PDPC website directly to read the law in full | **Not possible from this environment** (its network only allows certain sites). The rules in section 8 were taken from search results that quote those official pages. They are marked "excerpt" and the full text should be opened before relying on exact wording |
| 24 Dec | Speech recognition models from two usual download sites, to transcribe the videos | Blocked. A model published on GitHub worked, so all five videos were heard as well as watched |
| 24 Dec | A command to show the ends of two log files at once failed | Harmless; the files were read one at a time |

## 6. Technical decisions

| Decision | Why | Trade-off |
|---|---|---|
| **One switch for motion and 3D**, not two | The brief rules out several independent motion settings. 3D without motion would be a contradictory state | A visitor cannot keep 2D motion and turn off only 3D |
| **A device's "reduce motion" setting is respected until the visitor chooses otherwise** | The brief asks for it, and movement can make some people ill | The site looks calm on a computer with that setting on. One press of the footer switch turns everything on and is remembered |
| **The setting lives in the browser's local storage**, not in a cookie | It is never sent anywhere, so it needs no consent banner. It is listed in the Privacy Policy | It is per browser, not per person |
| **3D for the hero burger only** | One well-made object that reacts to the visitor is worth its download. More would slow the page and compete with the real food photos | |
| **The drawn (SVG) burger stays** | It appears with the first paint, plays its build-up, and is the fallback without 3D | Two versions of the burger must be kept alike. A unit test compares their colours and measurements |
| **The 3D burger is painted with three flat colours per layer and a dark outline** (`toon.ts`, drei's `Outlines`), not with lights and shadows | It has to stand beside a flat cartoon chicken. Realistic shading would look like a different website, and flat paint is cheaper for phones | |
| **3D is skipped** when motion is off, the visitor saves data, the phone reports 2 GB of memory or less, WebGL 2 is missing or done in software, or more than half of the greeting's frames take over 90 ms | The drawing is a complete picture on its own; a slide show is worse than a drawing | Browsers do not all report memory or data saving |
| **The burger draws only when something moves** | A picture at rest costs no battery. The hop turns it for about one second in every five while the hero is on screen; off screen nothing runs | |
| **GSAP only where movement must be able to change its mind** (pointer, 3D pose), always loaded after the page, always through `src/lib/gsap.ts` | Entrances and hover effects are cheaper in the stylesheet, and one owner per element avoids fights. GSAP's clock is told to stop quickly so a page at rest asks for no frames | GSAP's licence is free for commercial sites like this one but is not an open-source licence |
| **A phone number's code is replaced by a random label, not blanked** | The PDPA allows removing the link to a person instead of deleting. "How many different customers used this voucher" stays right, and no amount is touched | |
| **Consent is recorded as a time, not as a copy of the text** | `consent_at` plus the dated page in Git shows what somebody agreed to. No new table was needed | Someone has to look it up in Git |
| **Privacy Policy and Terms stay in English on every language version** | A translated legal text that nobody has reviewed could promise something wrong. The page says so in the reader's language, and the control inside it is translated | |
| **The Instagram viewer still loads without asking** | It is part of the page the owner wants, it is disclosed, and it loads only when someone scrolls near it. Whether to ask first is a question for the legal review | Instagram may set its own cookie |
| **Cards, buttons and the lamp do not use GSAP** | The stylesheet's own transitions already follow a moving target and can change their mind, so every page is spared a 27 KB download | |
| **The contact form has its own few lines of checks** instead of sending the server's validation library to every phone | A courtesy should not cost a download. A unit test runs the same samples through both, so they cannot drift apart | Two places to change if a rule changes |
| **One column of 73rem for header, content and footer** | 73rem is the least the navigation needs in Tamil, the longest language | |
| **Two dishes per row on phones** | Four of the six home dishes have no photo yet; one per row made the page very long | Names wrap to two or three lines on 320 px |
| **The five packages the owner listed are installed** (`gsap`, `@gsap/react`, `three`, `@react-three/fiber`, `@react-three/drei`), plus `@types/three` for development | The owner asked for them. Only the parts used are imported, and only where needed | More packages to keep updated |
| **No database change in this round** | `consent_at` with dated policy versions kept in this repository is enough evidence for a contact form | |

## 7. Video analysis

All five files played and were studied in full, with sound.

### Video 1: ten website animations to ask for (54 seconds)

| Technique | Decision for this site |
|---|---|
| Magnetic button (pulled towards the mouse, springs back) | **Use** on the main buttons, mouse only, at most 10 px |
| Cursor spotlight on dark areas | **Use** on the dark Journey band. Not in the hero, which stays clean by an earlier decision |
| Tilting card | **Use** on dish cards, a few degrees, mouse only |
| Scroll reveal, once only | Already on the site |
| Sticky menu bar that shrinks | Already sticky and frosted. **Shrinking rejected:** the owner asked earlier for the bar to keep exactly the same size |
| Hover feedback, dropdown menus, custom cursor, smooth scrolling | Already on the site |
| Back to top | **Use** in the footer, so it never covers content |

### Video 2: thirteen small interactions, "same design, only the motion changes" (60 seconds)

| Technique | Decision |
|---|---|
| Button press that gives and springs back | Already there |
| Tab indicator that slides | **Rejected:** if it ever failed, the chosen menu tab could be left without its highlight |
| Counting numbers | **Rejected:** the numbers here are years and facts. A year must never count up |
| Expanding cards, buttons with labels on hover | Not needed: labels are always visible, which is clearer |
| Magnetic buttons, spotlight | See video 1 |
| Icon that changes shape | Already there (menu button into a cross) |
| Direction-aware slides, interruptible animations | Principle adopted: every new effect starts from where the element is now, so it can be interrupted |
| Animated sorting, drag and drop | Not applicable: visitors have nothing to sort or drag |
| Animated undo | Only named; the clip ends before showing it |

### Video 3: five tips for publishing on the App Store (51 seconds)

This is **not about design**. It covers Apple's review rules, a developer's address becoming public in the EU, Apple's Small Business Program, showing an "update needed" screen in old versions, and nominating an app to be featured. None of it applies to a website. Keep it for the mobile app the owner plans later. The point about addresses matches an existing decision not to publish the registered address.

### Video 4: ten rules behind apps that feel fast (33 seconds)

| Rule | Decision |
|---|---|
| Accept any input format and tidy it for the user | **Use** for the phone number on the contact form |
| Show choices instead of making people remember | Already there (topic and outlet lists, language names) |
| "Labour illusion": show steps of work, even invented ones | **Rejected when invented.** Only real progress is ever shown |
| Check a field when the visitor leaves it | **Use** on the contact form |
| Show details step by step | Already there |
| Grey page outlines while loading | **Use** in place of the spinner |
| Show the result before the server answers | Not for enquiries: "sent" must mean it was really received |
| Respond within a tenth of a second | Checked in testing |
| Pre-selected choices | **Never for consent.** Fine for harmless settings |
| Say how long a wait will be | Not needed: no long waits for visitors |

### Video 5: twenty things so an app "doesn't get sued" (37 seconds)

The title overpromises: no list prevents a claim. Each point was checked against what this site really does.

| Point | Here |
|---|---|
| Privacy policy | Exists; to be updated (section 8) |
| Terms of service | Exist; to be updated |
| Refund policy | Not applicable: the site takes no orders or payments. Voucher conditions are in the Terms |
| Cookie policy, cookie banner | The site sets no advertising or tracking cookies. Statistics need the visitor's permission first. Cookies are explained in the Privacy Policy instead of a separate page |
| Check consent on forms | Contact form: a required box that is **not** ticked in advance; the time of consent is stored |
| Collect only what is needed | Followed: the phone number is optional, statistics are anonymous |
| Audit outside code | Listed in section 1 and in the Privacy Policy |
| No dark patterns, hidden fees, fake reviews or unsupported claims | Followed: no invented reviews or claims, prices missing from the menu say "Ask at stall" |
| Alt text, contrast, keyboard use | Checked in section 9 |
| Business details | Name and registration number are in the footer. A public contact for privacy questions is still missing (section 10) |
| Children's consent | No accounts, and nothing aimed at children. To be explained in the Privacy Policy |
| Unsubscribe link | Not applicable: no marketing messages are sent. Needed if that ever starts |
| Licensed pictures | Rights to some supplied dish pictures need the owner's confirmation (section 8) |
| Delete my data | Possible today: an administrator can permanently delete an enquiry. To be explained in the Privacy Policy |

## 8. Legal and compliance status

> This section was written by a software assistant, **not a lawyer**. It is not legal advice, and nothing here proves that the site complies with the law or protects against claims.

### What the site really collects

| Data | When | Kept for | Who can see it |
|---|---|---|---|
| Name, email, optional phone, topic, outlet, message, time of consent, scrambled internet address | A visitor sends the contact form and ticks the consent box | 2 years after its last update, then deleted automatically | Staff with the "enquiries" permission |
| Anonymous page and dish clicks, device type, search words | Only after the visitor presses "Allow" | 25 months | Staff, as totals |
| Language choice (cookie `a1_locale`) | The visitor picks a language | 1 year | Not used for statistics |
| Statistics answer and motion setting (browser storage) | The visitor makes the choice | Until they clear the browser | Never sent to us |
| Scrambled phone number | Staff enter it for a voucher limited per customer | 12 months after the promotion ended | Never shown |
| Scrambled internet address for limiting messages and statistics | Someone sends either | At most 3 days | Never shown |
| Staff sign-in attempts: e-mail typed, internet address, time, result | Someone tries to sign in to the admin | No automatic end (see section 10) | Administrators |

Not collected: customer accounts, payments, locations, marketing lists, content posted by users.

### Rules looked up, and how sure we are

"Excerpt" means the wording was seen in search results quoting the official page; the full page could not be opened from here.

| Topic | What it says | Source | Seen as |
|---|---|---|---|
| Data protection contact | At least one person must be made responsible, and the business contact details of at least one must be public | [PDPA 2012](https://sso.agc.gov.sg/Act/PDPA2012) s 11 | Excerpt |
| Consent | Consent counts only if the person was told the purpose first. It can be withdrawn at any time with reasonable notice | PDPA ss 14, 16, 20 | Excerpt |
| How long to keep data | Stop keeping personal data once the purpose is over and there is no legal or business need. No fixed period is set | PDPA s 25, [Key Concepts guidelines](https://www.pdpc.gov.sg/-/media/files/pdpc/pdf-files/advisory-guidelines/ag-on-key-concepts/advisory-guidelines-on-key-concepts-in-the-pdpa-17-may-2022.pdf) | Excerpt |
| Access and correction | People can ask to see or correct their data. If it takes longer than 30 days, tell them within that time when they will get an answer | PDPA ss 21, 22 | Excerpt |
| Overseas processing | Data may go abroad only with protection comparable to the PDPA, for example through a contract with the provider | PDPA s 26 | Excerpt |
| Data breaches | Assess quickly. Tell the PDPC within 3 calendar days of deciding that a breach is notifiable (likely significant harm, or 500 or more people) | [Breach regulations 2021](https://sso.agc.gov.sg/SL/PDPA2012-S64-2021) | Excerpt |
| Cookies | Consent is not needed for cookies that hold no personal data, or for something the visitor clearly asked for, such as a language preference | [Selected Topics guidelines](https://www.pdpc.gov.sg/-/media/files/pdpc/pdf-files/advisory-guidelines/ag-on-selected-topics/advisory-guidelines-on-the-pdpa-for-selected-topics-(revised-may-2024).pdf) | Excerpt, from an earlier edition |
| Children | From 13 a child may consent if the wording is easy to understand. Under 13, a parent or guardian consents | [PDPC children's guidelines, March 2024](https://www.pdpc.gov.sg/-/media/files/pdpc/pdf-files/advisory-guidelines/advisory-guidelines-on-the-pdpa-for-children's-personal-data-in-the-digital-environment_mar24.pdf) | Excerpt |
| Name and number on invoices | Invoices and official letters of a registered business must show its registered name and number | Business Names Registration Regulations 2015, reg 7 ([statutes site](https://sso.agc.gov.sg/SL/BNRA2014-S825-2015)) | Excerpt. Nothing found that covers websites; the site shows both anyway |
| Misleading claims | False or misleading claims, and false "limited time" offers, are unfair practices | [Consumer Protection (Fair Trading) Act](https://sso.agc.gov.sg/Act/CPFTA2003) | Excerpt |
| Allergens | Labelling rules cover pre-packed food. Sellers of other food should give the same information when asked | [Singapore Food Agency](https://www.sfa.gov.sg/regulatory-standards-frameworks-guidelines/food-labelling-packaging-guidelines/labelling-requirements-for-food) | Excerpt |
| Halal | Using a halal mark or certificate without MUIS approval is an offence | [AMLA s 88A](https://sso.agc.gov.sg/Act/AMLA1966?ProvIds=pr88A-) | Excerpt. The site makes no halal claim |
| Commissioned photos | Since 21 November 2021 the photographer owns the copyright unless a contract says otherwise, and should be credited | [IPOS factsheet](https://www.ipos.gov.sg/docs/default-source/resources-library/copyright/copyright-act-factsheet.pdf) | Excerpt |
| Marketing messages | Need a working unsubscribe route and Do Not Call checks | [Spam Control Act](https://sso.agc.gov.sg/Act/SCA2007) | Excerpt. Not applicable today |
| Visitors in the EU | A website that can merely be opened there is not enough to bring it under the GDPR; targeting EU customers would be | [GDPR recital 23](https://gdpr-info.eu/recitals/no-23/) | Excerpt |

### What was done, by how binding it is

The first column follows the excerpts above. A lawyer has not confirmed it.

| | What the website does now | Still open |
|---|---|---|
| **Required by law**, as far as we could check | Purpose told before consent, and consent never pre-ticked. Consent can be withdrawn (enquiry: on request; statistics: one press). Personal data is deleted when its purpose is over. Ways to see, correct and complain are described. Reasonable security. No halal or food safety claim, no invented "limited time" offer | **The owner must name a responsible person and publish a business contact.** The owner must accept the data protection terms of the service providers |
| **Recommended** | Asking before anonymous statistics (the law may not require it). Equal weight for yes and no. A list of everything the browser remembers. Naming every outside company. Telling staff that sign-ins are recorded. Written steps for requests and leaks. Tests that compare the policy with the code | An end date for staff sign-in records. Deleting receipts after their "keep until" date |
| **Optional, lowers risk** | Contents list and section links. One place for all periods. Google's font servers no longer allowed. Wording for children and for visitors abroad | Asking before the Instagram viewer loads. A bot check on the contact form (Turnstile is built in, needs keys) |
| **For a lawyer** | | The whole wording of the policy and terms. "By using the website you agree" (is that enough?). The limitation of liability. The 30-day promise. Rights to dish photos taken by others and to the press logo shown under "As featured in". Whether Instagram's cookies need consent |

### Which documents apply

| Document | Applies? | How it is covered |
|---|---|---|
| Privacy Policy, including the data protection notice | **Yes** | `/privacy` |
| Terms of use | **Yes** | `/terms` |
| Cookie information | **Yes**, short | A section of `/privacy`, and `/notices` |
| Third-party services, how long data is kept, deletion requests, complaints, children, overseas processing | **Yes** | Sections of `/privacy` |
| Acceptable use, copyright, disclaimer, liability | **Yes**, short | Sections of `/terms` |
| Allergen, halal, pricing and photo notices | **Yes** | `/notices`, edited in the admin |
| Security and incident steps | **Yes**, internal | `docs/PRIVACY_GUIDE.md`, not a page of the website |
| Refund and cancellation | **Only to say that it does not apply** | One section of `/terms`: no orders or payments here; what to do at the stall and on GrabFood |
| Customer accounts and registration, content posted by users, marketing consent | **No** | Nothing on the site does this. Revisit if that changes |

## 9. Testing and verification

### Baseline before any change (commit `194634c`, 25 December 2026)

| Check | Result |
|---|---|
| Production build | Passed, 16 seconds |
| Lint (`npx eslint .`) | Passed |
| Types (`npx tsc --noEmit`) | Passed |
| Unit tests | 238 of 238 |
| Database (integration) tests | 30 of 30 |
| SQL check (`node scripts/check-sql.mjs`) | 427 statements, no errors |
| Browser tests | 261 of 261 (Chromium) |

**Not covered by the browser tests:** Safari and Firefox, real phones, real graphics chips. The test browser draws 3D in software.

### Final results (25 December 2026, code of commit `a194961`)

Run on the final build, unless a line says otherwise; the pictures were taken along the way. An earlier full run, before the last corrections, is described in section 5.

| Check | Result |
|---|---|
| Production build | Passed here, and passed at Vercel, which installs everything afresh for each push (preview build of commit `8d31d5d`) |
| Lint, types | Passed, no messages |
| Unit tests | 309 of 309 (29 files) |
| Database (integration) tests | 33 of 33 (6 files) |
| SQL check | 428 statements, no errors |
| Browser tests | **350 of 350** (16 files, Chromium). All 261 from before this round are among them; three were adjusted to this round's changes (the larger burger, its 3D greeting, a centred first screen) and one got a more honest name |
| Accessibility rules (axe-core 4.14, WCAG 2.2 A and AA plus its good-practice rules) | 0 findings on 15 public and 17 admin pages, each at 1366 and 390 px |
| Contrast of public text against the real pixels behind it | 1,407 pieces of text on a laptop, 1,580 on a phone: all readable (4.5:1, large text 3:1) except the map's own credit line, 4.2:1 where it lies over the map. Measured on commit `b68a370`; no colour changed after it |
| Secrets | None of the server's secret values or key names in the 103 files a browser can download, nor in anything added this round. No source maps |
| Closed doors | Admin pages without signing in lead to the sign-in page; the export and the clean-up job answer 401. Security headers and the strict script policy are on every page |
| `npm audit` | 3 known findings, the same as before the round (section 10) |
| Looked at, in pictures | Home at 320, 390, 430, 1366 and 1920 px, and its end at 360 and 768 too; Our Story, outlets and contact at 320 and 1920; menu at 390; promotions and reviews at 320; contact in all four languages; the changed admin pages; four pages without JavaScript |

**Speed, home page, against the live version** (both builds on one computer, taking turns; middle value and, in brackets, lowest to highest):

| | Live until this release (`194634c`) | This round |
|---|---|---|
| Laptop: first paint | 164 ms (120 to 208) | 176 ms (164 to 200) |
| Laptop: largest text or picture | 208 ms (164 to 476) | 176 ms (164 to 200) |
| Phone slowed four times: first paint | 268 ms (248 to 312) | 288 ms (256 to 368) |
| Phone slowed four times: largest text or picture | 748 ms (716 to 824) | 720 ms (360 to 756) |
| Page moves by itself while loading | 0 | 0 |
| Page moves by itself while a phone scrolls to the end | 0.05 to 0.15 | **0** |
| Code downloaded | 169 KB | 170 KB, and 220 KB more for the 3D burger once the page is there (home page only) |
| Slowed phone: time the page could not answer a tap, all moments together | 156 ms (142 to 346) | 498 ms (403 to 528). Without 3D it is about the same as live (200 against 250 ms in the run that compared the two). The extra comes about 3.3 seconds in, when the 3D burger arrives, in four or five pieces of about 65 to 190 ms: a tap in one of those moments is answered that much later. About 60 % of it is loading and starting the 3D code, which a real slow phone also has to do; at most about 40 % comes from this computer having no graphics chip |
| Slowed phone: slow frames while scrolling | 4 % in the first screen, 3 % after it | 11 % while the 3D burger is in sight (43 % before the last corrections), 3 % after it |

The menu and contact pages load as before (162 and 162 KB of code on the live site, 164 and 165 KB now). Times from a test computer are good for comparing, not as a promise for a visitor's phone.

### How to run everything

See `PROJECT_LOG.md` section 5 for the setup. Quick checks: `npx tsc --noEmit`, `npx eslint .`, `npm test`. With a local database: `npm run test:integration`, `node scripts/check-sql.mjs`.

The browser tests need a fresh `npm run build`. One after another their parts add up to about 15 minutes. In four rounds, each with parts that run at the same time against one server (each part with its own `--output` folder), they take about 8:

1. `responsive`, `privacy public`, `security interactions`
2. `admin-flow admin-nav`, `motion-switch`, `header parity`
3. `hero`, `logo-home`, and `menu-tabs --fully-parallel` in two halves (`--shard=1/2`, `--shard=2/2`)
4. `e2e/motion.spec --fully-parallel` in two halves, `layout`; then `burger3d` by itself, because the test browser draws 3D with the processor

Stop and restart the server after a new build; the tests reuse a running one without checking its age. A test that fails only sometimes has a reason: every one found so far measured before the page had come to rest.

### After a release: checking the live site

- **Read only.** Never press "Allow anonymous analytics" (it would count), never open a dish, never send the form, never sign in.
- **Calmly.** One browser, one screen size at a time, pauses between pages. Vercel refuses files to computers that look like bots. A refused file has status 403 and the header `x-vercel-mitigated`; the page then looks undressed or does not react. Count such answers in every check, and when they appear, stop: what follows says nothing about the site. Do not try to get around the protection. `curl` is always refused from the build computer; use a real browser there.
- **Open the pictures yourself**, all sizes, also when every check passed. That is how the last flaw was found (section 5, 26 Dec).
- **From a second network too.** A web-fetch tool that runs elsewhere shows whether the pages answer for others (status, heading, `/api/health`), and whether a refusal is only about your own computer.
- **What to look at:** the first screen, the 3D burger, the footer switch (off, still off on another page, on again), the logo, the menu tabs, every page once, and the closed doors (admin page, export and clean-up job without signing in).
- **If something is wrong:** tell the owner at once. The version before can be made live again within seconds: Vercel → the project's overview → Production Deployment → **Instant Rollback** (on Vercel's free plan only the version directly before; so do not push anything else to `main` until the check is done). After a rollback new versions no longer go live by themselves until one is promoted again.

## 10. Outstanding issues

| Severity | Issue | Who |
|---|---|---|
| **High** | No public contact for privacy questions: the "Public email" setting is empty, and the live policy shows none either. The law asks for one, and only the owner can supply it (Admin → Settings; steps in `docs/PRIVACY_GUIDE.md`, section 1). Until then the policy points to the contact form and Security overview shows a reminder | Owner |
| Medium | Several dishes have no photo or price yet, including four of the six on the home page. Real photos will help more than any animation | Owner |
| Medium | Chinese, Malay and Tamil wording has not been reviewed by fluent speakers | Owner |
| Medium | Legal pages have not been reviewed by a lawyer. The questions to ask are in section 8, last row of "by how binding it is" | Owner |
| Medium | Data protection terms with the service providers (Vercel, Supabase, and Resend, Cloudflare, Anthropic if in use) cannot be checked from the code | Owner |
| Medium | The 3D burger has never been seen on a real phone or a real graphics chip (the test browser draws it with the processor). After the release, open the home page on an iPhone and on an older Android phone. On a phone that is too slow the drawing stays, or comes back by itself | Owner, then developer |
| Medium | The deletions promised in the Privacy Policy (enquiries after 2 years, voucher codes 12 months after a promotion) are done by a daily job that runs only if `CRON_SECRET` is set in Vercel. It was one of the three values copied when the site was first set up, but that cannot be seen from the code. **Where to look:** Admin → Security overview → "Scheduled data-retention clean-up". "CRON_SECRET is set" is enough: Vercel sends the job the same value that page has read. If it asks to set it: Vercel → the project → Settings → Environment Variables, then deploy again. The job's own log (Observability → Schedules → Cron Jobs → View Logs) says more (200 done, 401 secret, 500 a part failed), but Vercel's free plan keeps logs for one hour only and starts the job at any moment between 03:00 and 04:00 Singapore time | Owner |
| Low | The admin can say that the clean-up is set up, not when it last ran, and Vercel forgets it after an hour (row above). Storing the time and the result of the last run and showing them in Security overview would close that gap | Developer |
| Low | It cannot be seen from here whether Vercel's protection against bots ever holds back a real visitor; such a visitor would see a page without style. Nothing points to it: another network got all 13 pages and both files that were tried. To look: Vercel → the project → Firewall → Traffic, filter by the action "Challenge", group by country. Entries from the United States on 26 December 2026 from about 03:05 Singapore time are the check after the release (section 5). Whether Bot Protection is Off, Log or Challenge is under Firewall → Rules → Bot Management | Owner, once |
| Low | `npm audit` lists 3 known weaknesses (2 high, 1 moderate) inside `exceljs`: in `unzipper`, which it uses only to read Excel files, and in functions of `uuid` that it does not use. The site only writes Excel files (the admin's export), so neither can be reached. The only automatic "fix" is a step back to a version of January 2019, so do not run `npm audit fix --force`; update `exceljs` when a new version comes out | Developer |
| Low | The button that copies a voucher code says nothing if the browser refuses to copy, as some browsers inside other apps do. The code stays readable beside it | Developer |
| Low | On the two smallest screens (375×548 and 320×568) both hero buttons need a short scroll. Accepted: the headline and the picture are there | |
| Low | Chromium writes a harmless note into its console where the Instagram post is ("Allow attribute will take precedence over 'allowfullscreen'"). Older than this round: `InstagramEmbed.tsx` says the same thing twice; remove `allowFullScreen` the next time the file is changed | Developer |
| Low | Staff sign-in records have no automatic clean-up. They are protected from deletion on purpose; a retention rule needs a decision | Owner and developer |
| Low | Documents store a "keep until" date, but nothing deletes them when it passes | Developer |
| Low | Found on 25 Dec, older than this round: the proxy names a language for admin pages too, so the root layout gives them `data-site` and smooth scrolling, which were meant for public pages only. Nothing is broken by it and the admin has always run that way, so it was left alone; only the comments were corrected | Developer |
| Low | The Chinese, Malay and Tamil wording of the switch, its explanation and "Back to top" is a draft like the rest of the translations | Owner |

## 11. Next steps

1. **Owner:** set a public e-mail address for privacy questions (Admin → Settings → Public email). The law asks for one; it is the only high item in section 10.
2. **Owner:** open the live home page on a real iPhone and an older Android phone, and look once at Admin → Security overview, line "Scheduled data-retention clean-up" (section 10).
3. **Owner:** real photos and prices, first for the four home-page dishes that have none. This will do more for the site than any animation.
4. **Owner:** have the Chinese, Malay and Tamil texts read by fluent speakers, and the legal pages by a lawyer (questions in section 8).
5. **Developer:** the low items in section 10.

## 12. Last updated

**27 December 2026, Singapore time (release of one correction):** the owner approved publishing the button that grows with its words (`ConsentBanner.tsx`, section 5, 26 Dec), and `main` moved forward to it, together with the notes written since. Nothing else in the site changed; no SQL and no new environment variable. Instant Rollback now leads back to `e218173`, the release of 26 December, no longer to the version before round 6.

Checked on the live site right after (`a4d7ac8`), read only, one page after another, nothing refused: the button at 320 and 360 px on a touch phone in four languages, 8 of 8 (it is now up to 69 px high where it was fixed at 44), also looked at in pictures; then the whole check of 26 December again at 390 and 1366 px, 38 of 38. Not checked: the same gaps as on 26 December (a real phone, Safari, Firefox, Instagram's pictures, the signed-in admin).

**26 December 2026, Singapore time (release):** the owner approved round 6 and `main` was moved forward to it, which makes Vercel publish it. From now on the daily clean-up (between 03:00 and 04:00 Singapore time) follows the Privacy Policy: enquiries go 2 years after their last update, voucher phone codes 12 months after a promotion ended. The site is only weeks old, so nothing is due yet.

Checked on the live site afterwards, read only, in Chromium, one screen size at a time:

| What | Result |
|---|---|
| Production build at Vercel (`e218173`) | Succeeded |
| All checks of this table's next four rows together, at 320×568, 390×664, 768×1024, 1366×768 and 1920×1080 | **85 of 85** |
| New features: first screen, 3D burger, footer switch (off, still off on another page, on again), statistics question only after scrolling, nothing counted, no error of our own in the console | Right at all five sizes. The pictures then showed what no check had asked: words standing out of a button at 320 px (section 5); corrected and released on 27 December |
| Page moves by itself, while loading and while scrolling to the end | 0 at all five sizes (0.05 to 0.15 while scrolling before this release) |
| 12 more pages, English and three other languages, at 390 and 1366 px | All open, none too wide |
| Closed doors: admin page, export and clean-up job without signing in; the health answer | Sign-in page, 401, 401; healthy |
| Logo and menu tabs at 390, 768, 1366 and 1920 px (a separate check) | Every size passed its 12 checks once: the phone in the first run, the other three in the second. Neither run was clean as a whole, because files were refused (section 5) |
| 13 pages and the health answer, fetched from another network | All answered; 48 dishes, both outlets, database healthy |

Not checked: a real phone, Safari, Firefox, Instagram's own pictures (this computer may not load them), and anything behind the admin's sign-in.

**25 December 2026 (end of round 6):** everything in the plan is done, tested and recorded (section 9). The last step compared the final build with the live site and found two things worth fixing: the 3D burger held up slow phones, and the Instagram post pushed the page. Both are fixed. Next: the owner's decision about the release, and the owner's items in sections 10 and 11.

**25 December 2026 (late night):** step 6 (privacy) is finished and tested. Next: step 7, the full test run and a last look at every size and language.

**25 December 2026 (night):** step 5 (small interactions) is finished and tested. Next: step 6, privacy.

**25 December 2026 (evening):** steps 3 (layout) and 4 (3D burger) are finished and tested. Next: step 5, small interactions, then the privacy work.

**25 December 2026:** the "Motion & 3D" setting and the new footer are finished and tested (steps 1 and 2 of the plan). Next: step 3, layout.

**25 December 2026 (earlier):** file created. Baseline recorded, videos analysed, plan written. No site code changed yet.
