# Motion design system (customer website)

How the public website moves, and the rules that keep it calm, fast and accessible.

This covers the **customer-facing pages only**. The admin keeps its own calmer interface and only has small usability transitions (dialogs, toasts, the sidebar chevron). Nothing about the layout, brand, colours, typography, content, menu, popularity tracking, languages or navigation was changed: motion was added on top.

Branch: `claude/motion-design-system`. No database change, no new environment variable, **no new dependency**.

## Rules every effect follows

1. **A reason.** Each effect shows where something came from, what changed, or what can be pressed. Nothing moves just to move.
2. **No bounce, no overshoot, nothing flashes.** One family of soft curves and short distances (tokens below).
3. **Nothing is held back by an animation.** What is already on screen when a page opens is shown as it is: the script only ever hides content that is still *below* the screen, so the first screen never disappears and fades back in. Contact details and the contact form are readable and usable straight away. The hero headline is painted from the first frame; only the supporting items settle in behind it (about a second).
4. **Natural scrolling.** The browser owns the wheel, trackpad and touch. No scroll hijacking, no scroll locking, no scroll-snap. Smooth scrolling is native CSS and only affects jumps (anchors, the timeline's year buttons, the section dots).
5. **Transform and opacity only** for anything that runs while scrolling or in a loop. `will-change` is set only while an element is on screen.
6. **Nothing animates off screen.** Loops are paused by CSS until their section is near the viewport; scroll effects measure only while their element is near the screen.
7. **One scroll listener.** Every scroll-linked effect (parallax, the timeline, the progress line, the header colour) shares `src/components/site/scroll-engine.ts`: one passive listener, at most one animation frame per scroll burst, all measuring first and all writing afterwards. While the page is still, nothing runs (checked by a test).
8. **`prefers-reduced-motion` is honoured.** No travelling, no loops, no parallax, no cursor accent, instant scrolling. Colour changes remain and everything is simply there.
9. **Touch and small screens get less.** Parallax is off below 768 px and on touch devices; the cursor accent is for a mouse only; hover effects exist only where there is real hover.
10. **Decoration never takes clicks or keyboard focus.** Decorative layers are `aria-hidden` and `pointer-events: none`; the native cursor is never hidden.
11. **Text is revealed as whole blocks**, never split into words or letters (Chinese has no spaces, Tamil forms clusters, and the hero headline is edited in the admin).
12. **Illustrations are illustrations.** The mascot is the owner's existing artwork, animated, not redrawn. The decorative sparkles, chilli and leaf are simple flat shapes. None of them is a photograph, none is presented as one, and none replaces a real photo (the menu board banner is always the real photo).

## Tokens

One set of numbers for the whole public site. They live in `src/app/globals.css`; `src/lib/motion.ts` holds the TypeScript copies and `tests/unit/motion.test.ts` fails if the two drift apart.

| Token | Value | Used for |
|---|---|---|
| `--ease-brand` | `cubic-bezier(0.22, 1, 0.36, 1)` | The house curve: quick start, long soft landing. Entrances, hovers, lifts. |
| `--ease-flow` | `cubic-bezier(0.65, 0, 0.35, 1)` | Symmetric: wipes, panels, the timeline line. |
| `--ease-std` | `cubic-bezier(0.4, 0, 0.2, 1)` | Colour and opacity. |
| `--dur-fast` | 150 ms | Press feedback, colour, small icon moves. |
| `--dur-base` | 300 ms | Hover, links, dropdowns. |
| `--dur-slow` | 600 ms | Image settle, panel changes. |
| `--dur-reveal` | 800 ms | Scroll reveals. |
| `--stagger` / `--stagger-max` | 70 ms / 420 ms | Gap between siblings; a group never makes its last item wait longer than this. |
| `--dist-sm` / `--dist-md` / `--dist-lg` | 10 / 24 / 40 px | Captions and chips / the standard entrance / sideways entrances. |
| `--lift` | −4 px | Hover lift for cards. |

A block is hidden only after the script has *armed* it (`.is-armed`, set per element, and only if the block is still below the screen), so a page is never hidden by the motion layer without the script that would show it, and nothing that is already visible is ever hidden. `html.js-reveal` only records that the script is running.

## Building blocks

| Piece | What it does |
|---|---|
| `html[data-scroll-behavior="smooth"]` + `scroll-padding-top` | Native smooth scrolling for jumps; anchors stop below the sticky header (5 rem, 5.5 rem from 640 px). Admin pages keep instant jumps. |
| `scroll-engine.ts` | The shared scroll/resize scheduler (rule 7). |
| `Reveal` (`variant`) | Scroll reveals with one shared `IntersectionObserver`. Variants: `up`, `fade`, `left`, `right`, `scale`, `mask` (wipe from the top edge), `stagger` (the wrapper stays put; its `data-s` children arrive one after another). Props `delay`, `index` and `cols` (a grid cascades row by row). A block is revealed once and then forgotten, so nothing replays. **Arming:** a block that starts below the screen is hidden (`is-armed`) and revealed as it is scrolled to; a block that is already on screen, or above it, is never hidden. While the page is still arriving (no scroll yet, load event not over or under 1.5 s ago) a block that turns out to be on the first screen after being held back behind the loading spinner is shown at once (`.reveal-now`: transitions off for one frame). The scroll observer ignores the bottom 8 % of the screen on purpose (a block is revealed a little after it enters, not on its first pixel), so a second, zero-margin observer watches armed blocks only until the reader first scrolls: if the layout moves (a picture, a font or an embed arrives, or the page replaces its loading spinner) and leaves a block in that strip, it is shown instead of waiting for a scroll. Found on Reviews at 1440 × 900, where the footer began 21 px above the bottom edge and stayed hidden. `enter` (used for the menu cards) makes content that the reader asked for, such as another category, animate in even when it is mounted on screen. Why it works this way: with a page-wide "hide everything" switch the first screen of a streamed page was visible at 0 ms, hidden from about 40 ms and only faded back from about 500 ms (Contact page, measured); see "Measured results". |
| `data-s` + `sIndex(n)` | A child that follows its parent's reveal in order. |
| `data-settle` | A picture that settles in (1.07 → 1) while its parent is revealed. |
| `data-mask` | A wipe applied to an inner element (a clip-path would cut off the shadow of the card around it). |
| `data-deco` + `--deco-rot` | A decorative shape that settles into its tilt. |
| `data-stars` | Review stars that fill in one by one. |
| `SectionHeading` | Eyebrow, title and intro reveal as whole blocks. |
| `Parallax` (`speed`, `max`) | Moves a layer by `speed` × its distance from the middle of the screen, never more than `max` px. Off for reduced motion, touch and under 768 px. Used for the hero mascot and four hero ornaments, the stall photo, the menu board picture, the menu board banner and the Our Story photo. Speeds are 0.04 to 0.2, so nothing drifts out of place. |
| `Mascot` | The existing logo artwork with a float and gentle breathing (CSS, only while on screen), a one-time "hello" tilt the first time it is mostly in view, a hover tilt and press squish on an inner wrapper (so it never fights the float), and an optional blink: flat eyelids drawn over the same artwork every few seconds. The eye positions are constants in `Mascot.tsx` and belong to the artwork: update them if the logo is ever redrawn. Used on the hero, contact page, 404 pages, the menu page intro, the menu "no match" state and the timeline stage. |
| `LoopScope` + `.motion-loop` | Wraps slow ambient loops (background drift, twinkling ornaments). They are paused until the wrapper is on screen. |
| `HeroDecor` | Four flat SVG ornaments (sparkle ×2, chilli, leaf) at different parallax speeds behind the hero. |
| Hero choreography | `.hero-title` (the headline only settles up a few pixels, so it is never hidden), `.hero-item` for the rest in order, `.hero-mascot` for the mascot entrance. Plain CSS keyframes: they run from the first frame and need no JavaScript. Hovering or focusing a hero button makes the mascot hop. |
| `.card-lift` | Dish cards lift on hover (real hover only), a soft light follows the mouse inside the card, and a press squeezes it slightly. Photos zoom a little on hover. |
| `.nav-link` | Underline that grows from the left. A pseudo-element, so link size and position never change (the navbar's dimensions are unchanged). |
| `.menu-pop` | Dropdown (language menu) opens with a short fade and drop and closes at once. |
| Drawer | Panel and items ease in with a short stagger. |
| Hamburger | The outer bars glide to the middle while they turn (translate + rotate, compositor only), so the icon morphs into the cross instead of jumping. Resting positions are unchanged. |
| Buttons | Shared `.btn`: rises 2 px on hover (public pages), squeezes on press. |
| Form feedback | `.msg-in` slides messages in; `SuccessCheck` draws a tick when the contact form is sent; the voucher-copy pill turns green and shows a tick; a focused field turns its label brand green. |
| `OutletMap` | Pins drop in once when the map first scrolls into view; the chosen pin grows; the matching outlet card is highlighted. Opening-hours indicators are untouched. |
| `CursorFollower` | Desktop only: a small dot plus a trailing ring that grows over links, more over dish cards, shrinks over text fields. Ignores pointer events, never hides the native cursor, stops its frame loop once the ring has caught up. |
| `JourneyTimeline` | The scroll-driven timeline (next section). |
| `HomeScrollUI` | The home page's progress line and section dots, on the shared scroll engine. |
| `HashScroll` | Makes an address that ends in a `#section` (a shared link such as `/#visit` or `/our-story#journey-2019`) land on that section. Pages stream in behind a loading spinner and the browser makes its single attempt to jump while the section is still hidden, so on the live site before this fix the jump often failed and the visitor stayed at the top (it landed in 8 to 11 of 16 attempts on desktop and 2 to 4 of 16 on a throttled phone, across test runs; with `HashScroll` 16 of 16 on both). It runs once per full page load, only if the browser did not get there itself, waits for the section to be shown (a `ResizeObserver`, no polling), and gives up the moment the reader scrolls, touches or presses a key (or after 8 seconds). |

## Our Journey timeline

Used on the home page (dark band) and the Our Story page. It shows whichever milestones an admin has published (2000, 2012, 2019 and Today at the moment); the count is not fixed and nothing about the history is written in code.

**Active milestone.** On every scroll frame the component measures where each milestone's marker is and compares it with a reading line 40 % of the way down the space under the sticky bars. The active milestone is the last one whose marker has reached the line (`activeMilestone` in `src/lib/journey-scroll.ts`). It is computed from the real position every time (no timers, no "scrolled past" flags), so it is right when scrolling fast or slowly, backwards, after a resize, after images or fonts load, and after opening the page at a `#journey-2012` address.

**Progress line.** `railProgress` turns the same measurements into a 0 → 1 fill that reaches milestone *i* exactly when its marker reaches the line and fills smoothly in between; `segmentFill` splits it into one segment per gap. The fill is drawn with `scaleY`, so it costs no layout.

**States.** Each milestone is `past`, `active` or `upcoming` (`data-state`):

- active: darker gold label, slightly larger, filled marker with a single ripple, full-strength text;
- past: ticked marker, filled line segment, text at 90 %;
- upcoming: quieter (text at 74 %, label recoloured, never faded with opacity) but always readable: all text keeps at least 4.5 : 1 contrast on both backgrounds (measured, see below).

**Layouts.** One markup, three presentations:

- *Phones*: a small sticky pill of years (it slides to the current year) above a vertical timeline whose line fills as you read.
- *Tablets* (from 768 px): the same, with a column of large years beside the line.
- *Wide* (≥ 1024 px wide **and** ≥ 620 px tall): the years become a rail beside a sticky stage that changes with the milestone while the text scrolls past on the right.

The sticky part never takes more than a small share of the screen (the pill below wide; a 30 rem stage on wide screens), and there are no long sticky sections or scroll traps. A phone held sideways uses the pill layout.

**Years are links.** Each year is a real `#journey-…` link: it works without JavaScript, can be opened in a new tab, and from the keyboard (Enter). A plain click scrolls smoothly so the milestone lands just below the sticky bars and is the current one when the scroll ends. The current year has `aria-current="step"`.

**Landing on a year, on tall screens.** The year is current once its marker is above the reading line, and the *next* year is current once its marker is. If the next milestone is closer to this one than the gap between the landing position and the reading line, the next year would win and the wrong one would be highlighted (found by testing, in this branch before release: 66 of 168 landings on phones and tablets from 412 to 1024 px wide, clicked or opened by address). Two things prevent it:

- every milestone has a minimum height in `globals.css` (`.j-step:not(:last-child)`), worked out from the reading-line fraction, so a milestone that is landed on always leaves the next one below the line. It is plain CSS, so it also covers a `#journey-…` address opened directly, before any script has run;
- for a click, `landingScroll` (`src/lib/journey-scroll.ts`) also checks the real positions and, if it must, stops a little lower than the usual landing spot.

**Visible effect:** on phones from about 390 × 844 upwards and on tablets held upright, a milestone is now at least about 40 % of the screen tall, so there is more empty space under a short milestone than before. Measured on Our Story: at 412 × 915 the three milestones are 305 px tall instead of 205 to 263 px (the page is 186 px longer); at 768 × 1024, 349 px instead of 224 to 260 px (337 px longer); at 820 × 1180, 411 px (551 px longer). Phones of 375 × 667 and smaller are unchanged, and so are laptop screens (on a 1024 × 1366 tablet the wide layout grows by 23 px per milestone). This is the price of making the landing reliable; nothing else about the layout changed.

`tests/unit/motion.test.ts` reads the two CSS rules and fails if the floor ever stops covering the reading-line distance (checked from 480 to 1366 px tall stacked and 620 to 2160 px tall wide), and a 400-case property test checks that the clicked milestone is current and the next one is not.

**No photos exist for the milestones**, so the stage is typographic (the year and its date label). If an admin attaches a photo to a milestone, the stage shows it with a wipe and the list shows the same photo in its text column (with its caption and credit). No stall or menu board photo is ever attached to a year automatically.

**Mascot.** The badge on the stage nods at each new milestone and waves at the last one ("Today"); skipped under reduced motion.

**Accessibility.** The stage is decoration (`aria-hidden`); every milestone's text is in the page, in order, in every layout. Past / active / upcoming styling applies only once the script has run, so without it everything is plainly visible.

## Reduced motion

`@media (prefers-reduced-motion: reduce)` in `globals.css` ends all travelling and looping: animations run once, instantly; transitions are instant; smooth scrolling is turned off; `Reveal` marks everything visible; `Parallax` and the cursor accent switch off. The timeline still tracks the reader, because that is information, not decoration.

## Measured results

Everything below was run in the build container: Linux, a production build (`next build`, then `next start`), a local PostgreSQL 16 and **Chromium only**: desktop, plus Chromium's *emulation* of phones and tablets (screen size, pixel ratio, touch, user agent, and a CPU slowed four times for "slow phone"). There was no Safari or Firefox engine and no real iPhone or Android. Timings come from a software-rendered sandbox, so they are good for comparing two builds measured the same way and poor as absolute numbers. "main" is the site as it was before this work (commit `1cac250`), built and served the same way next to this branch. Only numbers that were actually observed are listed.

### The test suites (final code)

| Check | Result |
|---|---|
| `eslint src tests` | no problems |
| `tsc --noEmit` | no errors |
| Unit tests (Vitest) | 17 files, 195 tests passed (30 of them in `tests/unit/motion.test.ts`) |
| `node scripts/check-sql.mjs` | 427 statements, no schema errors |
| Integration tests (PostgreSQL 16, as `a1_app`) | 5 files, 30 tests passed |
| End-to-end tests (Playwright, Chromium) | 81 passed in 1.9 minutes; 48 of them are the motion tests in `tests/e2e/motion.spec.ts` |
| `next build` | succeeded, no warnings, 51 static pages |

The motion tests check: the timeline following the scroll forwards and backwards on both pages; exactly one current year; clicked years and `#journey-…` addresses landing clear of the sticky bars (phones, tablets, a phone held sideways and three tall screens); keyboard use; Chinese, Malay and Tamil at 320 px; no sideways scrolling at five widths; reduced motion (nothing hidden, instant scrolling); no loops running off screen and no animation frames while the page is still; the hero headline and the contact details being there at once; a streamed page's first screen appearing whole on a slow phone; blocks further down waiting out of sight; a block in the last pixels of the first screen being shown; menu category switches animating and menu search results not; the cursor accent never hiding the real cursor; the menu button's cross; JavaScript off; and touch phones having neither a cursor accent nor parallax.

### Behaviour, measured with probe scripts on the production build

| What | main (before) | This branch |
|---|---|---|
| First screen of a page still fading 160 ms after it appears (10 loads each) | Contact: 1 of 10 on desktop, 7 of 10 on a slow phone. Menu: 5 and 8 of 10 | 0 of 10 in all six cases (Contact, Our Story, Menu; desktop and slow phone), counting every block that touches the first screen, bottom strip included |
| A block left hidden in the bottom 8 % of the first screen (7 screen sizes × 6 pages × 2 loads = 84 loads) | not measured | 0 of 84 (1 of 84 before the arrival observer: Reviews at 1440 × 900) |
| Opening `/#journey` lands on the section (16 loads each) | desktop 8 of 16, slow phone 3 of 16 in the final run (8 to 11 and 2 to 4 across runs) | 16 of 16 on both |
| A clicked year, or an opened `#journey-…` address, makes that year the current one: every year forwards then backwards, plus every address, at 14 screen sizes from 320 × 568 to 1440 × 900 (tablets upright and sideways, a phone sideways) | not measured on main (it has an older timeline) | 0 of 336 wrong on Our Story and Home (66 of 168 wrong on each before the landing rule) |
| The same, on a slow phone (Our Story, 6 sizes) | | 0 of 72 wrong |
| The same, Chinese and Tamil Our Story (5 sizes) | | 0 of 120 wrong |
| Navbar height, logo and name width, clipping, overflow and colours at the top and when scrolled (4 languages × 6 widths = 24) | | 24 of 24 identical to main: 64 px high at 320 and 375 px, 72 px from 768 px; logo and name 180, 197 and 351 px wide |
| 10 device profiles (iPhone SE, 13 and 14 Pro Max; iPhone 13 sideways; iPad Mini upright and sideways; Galaxy S9+; Pixel 7 upright and sideways; Galaxy Tab S4) × 6 pages = 60 loads | | no sideways scrolling anywhere; header 64 or 72 px as designed; no cursor accent and no parallax on any touch profile; the third year clicked on Our Story landed clear of the bars and became the current one on all 10 |
| Text contrast in the timeline (every state, light and dark background, desktop and phone) | | at least 5.05 : 1 on every state (lowest: the source links and the active label on the light page; the "upcoming" body text is 5.14 : 1 on the light page and 6.72 : 1 on the dark band) |

The one console message the device sweep reported (9 of the 10 profiles, home page only) is "Permissions policy violation: unload is not allowed in this document", written by Instagram's own embed scripts (`static.cdninstagram.com`). Nothing in this code listens for `unload`, and the same three Instagram scripts produce it on main (5 or 13 messages per load on either build, depending on how the embed happens to load).

### Speed, this branch against main

Final build, desktop at 1280 px; "slow phone" is a Pixel 7 emulation with the CPU four times slower. Single page loads unless a count is given; first-paint times were measured by alternating the two builds.

| | main | This branch |
|---|---|---|
| JavaScript loaded per page (decoded), six pages | 501 to 681 KB (154 to 208 KB gzipped) | 506 to 690 KB (156 to 211 KB gzipped): **+5 to +9 KB, +2 to +3 KB gzipped**, and one extra file on four of the six pages |
| Animation frames scheduled while a page sits still (2 s) | 0 | 0 on all six pages, desktop and phone |
| Layout shift (CLS; 0.1 or less counts as good) | 0 everywhere except Reviews on desktop 0.0754 and the home page on a phone 0.1538 | Reviews on desktop 0.0754 (identical, pre-existing); Contact on desktop 0.0005 (0 on main in this run); home page on a phone 0.0513. Both home page values are Instagram's embed growing and pushing the footer (one shift here, three on main in this run), so that difference is the embed's timing, not this work |
| First contentful paint, median of 8 loads, desktop | Home 180, Menu 144, Contact 120, Our Story 132 ms | 168, 144, 128, 132 ms |
| Desktop home page only, 16 alternating loads: first contentful paint, and when the main heading is first visible (medians) | 164 ms and 101 ms | 180 ms and 122 ms |
| Home page HTML | 167,895 bytes (29,369 gzipped) | 177,939 bytes (31,366 gzipped) |
| First contentful paint, median of 6 loads, slow phone | Home 236, Menu 216, Contact 228, Our Story 248 ms | 248, 220, 240, 236 ms |
| Slow frames (over 50 ms) during a scripted scroll through the whole page, 5 alternating runs | Menu on a slow phone: 0 in every run. Home on desktop: 1 to 4 per run (median 2) | Menu on a slow phone: 0 in every run. Home on desktop: 1 to 4 per run (median 3). Worst frame about 67 ms on both |

Reading the table: on the other pages and on the slow phone, first-paint differences are within about 12 ms either way, which is the noise of this sandbox. **The desktop home page is the one place this branch looks slower, and it is a small real cost rather than noise**: with 16 alternating loads the first paint is 16 ms later at the median (180 against 164 ms) and the main heading is visible 21 ms later (122 against 101 ms); a run of 8 loads showed the heading 54 ms later (160 against 106) and the first paint 12 ms earlier, and an earlier build had shown the first paint 48 ms later. Roughly 20 ms is the best estimate; the home page carries 10 KB more HTML (the hero decorations, the timeline stage and wrappers) and a little more script. The slow frames on the desktop home page exist on main too and are rendering work (style, layout and paint), not script: across the five runs script was 59 ms of 780 ms of slow frames on this branch and 44 ms of 599 ms on main. One earlier single run showed 10 slow frames on the Menu page on a slow phone; it did not repeat in five alternating runs (0 and 0), so it was treated as noise. Not measured: real devices, real networks, battery, Lighthouse scores.

## Decisions and things deliberately not done

- **No smooth-scroll library (Lenis or similar).** Native CSS smooth scrolling gives smooth anchors, and the browser keeps real scroll physics (wheel, trackpad, touch momentum). A library takes over the scroll, fights the Leaflet map and dialogs for wheel events, and breaks the "never hijack scrolling" rule.
- **`data-scroll-behavior="smooth"` on `<html>`** is needed so Next.js stops animating its own scroll-to-top.
- **No scroll-snap.** It makes scrolling feel forced.
- **No split-text effects** (rule 11).
- **No counters.** Only three genuine numbers appear on the site (2000, 26 years, press mentions) and a year must never count up.
- **No animated dividers or page-transition wrapper.** They would change the design, double up with `Reveal` and put the largest paint at risk.
- **No sliding pill under the menu category tabs**, to avoid any chance of an invisible selected tab.
- **No new mascot poses.** No image-generation tool was available, so the artwork was animated rather than redrawn; the blink is drawn over it from measured eye positions.
- **No stall or menu board photo is used as a milestone photo.**

## Known limitations

- **Tested in Chromium only** (desktop and mobile emulation). Safari and Firefox, and real iOS and Android devices, were not tested. Scroll behaviour on iOS is native, which is why the design avoids scroll-linked tricks on touch.
- **The new Chinese, Malay and Tamil wording** for the timeline navigation label (`story.timelineNav`) is an unreviewed draft: have fluent speakers check it.
- **There is no page-transition animation.** When a page opens (a full load or a link click inside the site) its first screen simply appears; only content further down animates in as it is scrolled to. Landing on a `/#section` address still fades in the blocks of the section it lands on, exactly as before this work (not changed).
- **Pre-existing, not caused by this work:** while a page streams in behind `[lang]/loading.tsx`, its content is held in a hidden wrapper that a script reveals; with JavaScript switched off the visitor sees only the spinner. The motion layer itself never hides anything without JavaScript.
- **Pre-existing, third party:** Instagram's own embed grows a little after it loads (640 → 683 px in testing), which can push the footer once. The same shift was measured on the live `main` build. Its loading placeholder used to pulse for ever if Instagram could not load; it now pulses five times and rests.
- **Pre-existing:** on a very short page (for example Reviews with few reviews) the footer moves into view when the loading spinner is replaced, a layout shift of about 0.075 at first paint. The same value was measured on `main`.

## Adding a new animation

1. Check rule 1: what does it tell the reader? If nothing, don't.
2. Use the tokens (`var(--dur-*)`, `var(--ease-*)`, `--dist-*`), never ad-hoc numbers.
3. Prefer a `Reveal` variant or an existing `data-*` hook before writing new CSS.
4. Animate `transform` and `opacity` only. **In Tailwind v4, `translate-*`, `scale-*` and `rotate-*` utilities set the separate `translate`, `scale` and `rotate` properties**, so a hand-written `transition-[...]` list must name those, not `transform` (a mistake of this kind made some transitions snap during development and was fixed).
5. Loops need `LoopScope`/`.motion-loop` (paused until on screen) or a finite iteration count.
6. Decoration: `aria-hidden`, `pointer-events: none`.
7. Add it to the reduced-motion block if it is not already neutralised by the catch-all rule.
8. Add a check to `tests/e2e/motion.spec.ts` when there is behaviour to protect.

## Files

`src/lib/motion.ts`, `src/lib/journey-scroll.ts`, `src/components/site/{scroll-engine.ts, Reveal.tsx, Parallax.tsx, SectionHeading.tsx, Mascot.tsx, LoopScope.tsx, HeroDecor.tsx, JourneyTimeline.tsx, CursorFollower.tsx, HomeScrollUI.tsx, HashScroll.tsx}`, `src/components/ui/SuccessCheck.tsx`, `src/app/globals.css` (tokens and every motion rule), `tests/unit/motion.test.ts`, `tests/e2e/motion.spec.ts`.
