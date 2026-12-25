# Motion design system (customer website)

How the public website moves, and the rules that keep it calm, fast and accessible.

This covers the **customer-facing pages only**. The admin keeps its own calmer interface and only has small usability transitions (dialogs, toasts, the sidebar chevron). Nothing about the layout, brand, colours, typography, content, menu, popularity tracking, languages or navigation was changed: motion was added on top.

Branch: `claude/motion-design-system`. No database change, no new environment variable, **no new dependency**.

**Refinement round (the second pass on this branch).** After the first motion pass the owner supplied reference pictures and a new brief. Four things changed: *Our Journey* was rebuilt to match the references (below); the navbar's brand name became one line in one style at every width (`.brand-box`, `tests/e2e/header.spec.ts`); the mascot assets were corrected so every use carries the white tummy circle with the green A1, with a new transparent serving pose (`docs/ASSETS.md`, "Mascot poses"); and the home hero was rebuilt around that mascot (section "Hero (home page)" below). The cursor accent got the brand colours, and small tap targets were enlarged on touch screens.

## Rules every effect follows

1. **A reason.** Each effect shows where something came from, what changed, or what can be pressed. Nothing moves just to move.
2. **No bounce, no overshoot, nothing flashes.** One family of soft curves and short distances (tokens below).
3. **Nothing is held back by an animation.** What is already on screen when a page opens is shown as it is: the script only ever hides content that is still *below* the screen, so the first screen never disappears and fades back in. Contact details and the contact form are readable and usable straight away. The hero headline is painted from the first frame; only the supporting items settle in behind it (about a second).
4. **Natural scrolling.** The browser owns the wheel, trackpad and touch. No scroll hijacking, no scroll locking, no scroll-snap. Smooth scrolling is native CSS and only affects jumps (anchors, the timeline's year buttons, the section dots).
5. **Transform and opacity only** for anything that runs while scrolling or in a loop. `will-change` is set only while an element is on screen.
6. **Nothing animates off screen.** Loops are paused by CSS until their section is near the viewport; scroll effects measure only while their element is near the screen.
7. **One scroll listener.** Every scroll-linked effect (parallax, the timeline, the progress line, the header colour) shares `src/components/site/scroll-engine.ts`: one passive listener, at most one animation frame per scroll burst, all measuring first and all writing afterwards. While the page is still, nothing runs (checked by a test).
8. **One setting decides whether anything moves: "Motion & 3D"** (`src/lib/motion-pref.ts`, the switch in the footer). It is on by default; without a choice of the visitor's own, a device that asks for less motion (`prefers-reduced-motion`) is honoured. Never ask the device directly in a component: read `calmMotion`, and key styles on `html[data-motion="off"]`. With motion off: no travelling, no loops, no parallax, no cursor accent, instant scrolling (also the jumps from the logo and the menu tabs). Colour changes remain. The Our Journey timeline keeps following the scroll the calm way: text fades in and the gold line and markers fill as far as the reader has scrolled, but nothing slides, grows or drifts (see "Reduced motion").
9. **Touch and small screens get less.** Parallax is off below 768 px and on touch devices; the cursor accent is for a mouse only; hover effects exist only where there is real hover.
10. **Decoration never takes clicks or keyboard focus.** Decorative layers are `aria-hidden` and `pointer-events: none`; the native cursor is never hidden.
11. **Text is revealed as whole blocks**, never split into words or letters (Chinese has no spaces, Tamil forms clusters, and the hero headline is edited in the admin).
12. **Illustrations are illustrations.** The mascot is the owner's artwork (the badge, and the serving pose cut from the sticker sheet the owner supplied), animated simply and never glittering. The hero's burger and pan are original hand-drawn vector cartoons. None of them is a photograph, none is presented as one, and none replaces a real photo (the menu board banner is always the real photo).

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
| `Parallax` (`speed`, `max`) | Moves a layer by `speed` × its distance from the middle of the screen, never more than `max` px. Off for reduced motion, touch and under 768 px. Used for the hero picture (mascot, plate, burger and pan drift together as one unit, so they never move against each other), the stall photo, the menu board picture, the menu board banner and the Our Story photo. Speeds are 0.04 to 0.2, so nothing drifts out of place. |
| `Mascot` | The existing logo artwork with a float and gentle breathing (CSS, only while on screen), a one-time "hello" tilt the first time it is mostly in view, a hover tilt and press squish on an inner wrapper (so it never fights the float), and an optional blink: flat eyelids drawn over the same artwork every few seconds. The eye positions are constants in `Mascot.tsx` and belong to the artwork: update them if the logo is ever redrawn. Used on the hero (the transparent serving pose, no blink: the blink overlay is drawn for the badge artwork only), the contact page, 404 pages, the menu page intro and the menu "no match" state. |
| `LoopScope` + `.motion-loop` | Wraps loops that run for ever (the hero's flames, steam, chicken toss and burger bounce). They are paused until the wrapper is on screen. The pause rule is `.motion-loop.motion-loop` on purpose (see "Adding a new animation"). |
| `HeroKitchen` | The hero picture: the mascot, a flat plate behind it, a burger that builds itself and a pan with a tossed piece of chicken. Its own section below. |
| Hero choreography | `.hero-title` (the headline only settles up a few pixels, so it is never hidden), `.hero-item` for the rest in order, `.hero-mascot` for the mascot entrance. Plain CSS keyframes: they run from the first frame and need no JavaScript. Hovering or focusing a hero button makes the mascot hop. |
| `.card-lift` | Dish cards lift on hover (real hover only), a soft light follows the mouse inside the card, and a press squeezes it slightly. Photos zoom a little on hover. |
| `.nav-link` | Underline that grows from the left. A pseudo-element, so link size and position never change (the navbar's dimensions are unchanged). |
| `.menu-pop` | Dropdown (language menu) opens with a short fade and drop and closes at once. |
| Drawer | Panel and items ease in with a short stagger. |
| Hamburger | The outer bars glide to the middle while they turn (translate + rotate, compositor only), so the icon morphs into the cross instead of jumping. Resting positions are unchanged. |
| Buttons | Shared `.btn`: rises 2 px on hover (public pages), squeezes on press. |
| Form feedback | `.msg-in` slides messages in; `SuccessCheck` draws a tick when the contact form is sent; the voucher-copy pill turns green and shows a tick; a focused field turns its label brand green. |
| `OutletMap` | Pins drop in once when the map first scrolls into view; the chosen pin grows; the matching outlet card is highlighted. Opening-hours indicators are untouched. |
| `CursorFollower` | Desktop only (a mouse: `(hover: hover) and (pointer: fine)`, and not reduced motion): a yolk-yellow dot plus a trailing golden ring, each with a thin dark edge so they read on cream, white, photos and the dark hero. The ring grows over links and buttons (yellow tint), more over dish cards (green edge) and shrinks over text fields, where the dot hides so the text cursor is the only marker. Ignores pointer events, never hides the native cursor, never touches selection, focus or keyboard, uses passive listeners, and stops its frame loop once the ring has caught up. Hidden by CSS on touch screens and for reduced motion. Tests: `tests/unit/cursor.test.ts`, and one browser test in `motion.spec.ts`. |
| `JourneyTimeline` | The scroll-driven timeline (next section). |
| `HomeScrollUI` | The home page's progress line and section dots, on the shared scroll engine. |
| `HashScroll` | Makes an address that ends in a `#section` (a shared link such as `/#visit` or `/our-story#journey-2019`) land on that section. Pages stream in behind a loading spinner and the browser makes its single attempt to jump while the section is still hidden, so on the live site before this fix the jump often failed and the visitor stayed at the top (it landed in 8 to 11 of 16 attempts on desktop and 2 to 4 of 16 on a throttled phone, across test runs; with `HashScroll` 16 of 16 on both). It runs once per full page load, only if the browser did not get there itself, waits for the section to be shown (a `ResizeObserver`, no polling), and gives up the moment the reader scrolls, touches or presses a key (or after 8 seconds). |

## Our Journey timeline

Used on the home page (dark band) and the Our Story page (light), by the same component (`JourneyTimeline`, tone `dark` or `light`). It shows whichever milestones an admin has published (2000, 2012, 2019 and Today at the moment); the count is not fixed and nothing about the history is written in code. The disclaimer under it ("Historical references describe the business at the time of writing; they are not a record of continuous operation at any one location.") is unchanged.

**What it looks like.** It was rebuilt to match the two reference pictures the owner supplied (the dark home band and the cream Our Story page). A vertical gold line with one marker (a dot) per milestone. From 768 px the milestones alternate: the big gold year on one side of the line, the label, title and text on the other, flipping every row. Below 768 px the year sits above its text beside a line on the left. The big year is decoration (`aria-hidden`); the label ("2000", "Today") says the same in text. The earlier design's patterned "checker" panel, sticky stage, pill of years and rail are gone, and so are the year-jump links (they belonged to that design; the string `story.timelineNav` was removed from all four languages).

**How the scroll effect works.** The timeline is *scrubbed* by the real scroll position, not triggered by it. On every scroll frame the shared scroll engine calls the component, which measures where each marker is on the screen and writes three numbers on each milestone. The arithmetic is in `src/lib/journey-scroll.ts` (pure functions of numbers, unit-tested); the look is in `globals.css` ("Our Journey timeline").

| Number | Range | Meaning |
|---|---|---|
| `--p` | 0 … 1 | How far the milestone has arrived: 0 while its marker is at or below 96 % of the screen height, 1 once the marker has reached the tip of the line (62 % down the screen), smooth in between (`appear`). |
| `--d` | −1 … 1 | Where the milestone is relative to the tip of the line: a small parallax on the big year (`drift`). Off on touch screens. |
| `--f` | 0 … 1 | How much of the line below a marker is filled (`gapFills`): the tip of the fill is exactly the tip of the line. |

The CSS turns them into the effect: the year rises, grows and fades in slightly ahead of its text; the label, title, photo, text and source link then arrive part by part from the same scroll position; the marker's ring fills with yolk; the gold line draws down to the tip. Nothing uses a timer, a transition or a "has been seen" flag, so the page plays backwards when you scroll up, and it is right after a fast scroll, a resize, a font or image arriving, or opening an address like `/our-story#journey-2019`. The page is never pinned and scrolling is never taken over.

**Cost.** Marker positions are measured once and cached (measured again only when the layout changes: resize, fonts, images, language). A scroll frame costs one layout read and a few custom-property writes, and only for values that changed by more than 0.002. The first reading arms every milestone, even from far below, so they are waiting (not yet arrived) when the reader scrolls near; after that nothing runs while the section is more than 200 px off screen.

**Without JavaScript** nothing is written and the CSS defaults apply: every milestone fully shown, in place, with the line full.

**With reduced motion** the page is still scrubbed, calmly: the script keeps writing `--p` and `--f` (so the text still fades in and the markers and the gold line still fill as far as the reader has scrolled, and it plays backwards exactly), but it does not write `--d`, and `globals.css` sets `translate: none; scale: none` on the years, the text parts, the marker fill and the photos, and keeps `--d` at 0 over anything already written. Nothing slides, zooms or drifts. (Before 2026-12-15 reduced motion simply showed everything with the line full; that left a visitor whose computer asks for reduced motion with a timeline that never reacted, which looked like "the animation is missing on desktop".) Changing the system setting while the page is open starts the page's reading again from nothing.

**Accessibility.** An ordered list with one `<li>` per milestone (an id such as `journey-2012`, so addresses with a `#` work), real headings and real text, in order, in every layout. Source links open in a new tab and say so (screen-reader text). Text contrast, computed from the colour values in the stylesheet (not measured in a rendered page): on the light page, the gold year and label 5.05 : 1 (large text; 3 : 1 is needed), body text 11.15 : 1, captions 5.48 : 1, source links 6.22 : 1; on the dark band, the year 6.75 : 1, label and links 12.00 : 1, body text 11.29 : 1, captions 7.75 : 1.

**No photos exist for the milestones**, so the layout is typographic. If an admin attaches a photo to a milestone it appears in the text column (with its caption and credit) and settles in as the milestone arrives. No stall or menu board photo is ever attached to a year automatically.

**Tests.** `tests/unit/motion.test.ts` covers the scroll maths (smooth start and landing, reversible, no jumps, a screen of no height, the fill's tip on the tip of the line) and the stylesheet (no leftover sticky/checker design, defaults to "everything arrived", reduced motion cancels every slide, zoom and drift but leaves the fades and the line following the scroll, no timers or transitions). `tests/e2e/motion.spec.ts` ("Journey timeline: …") checks, in Chromium: four milestones in order with their years; later ones wait below and one is fully shown once the line has reached it; parts ease in and un-arrive going back up; the line fills and empties; no sticky stage or patterned panel; opening a milestone's address lands on it clear of the header; scrolling stays natural; alternating sides at desktop and tablet sizes and the stacked layout on phones, never overlapping; no sideways scrolling on phones; reduced motion (still scrubbed by the scroll, fading and filling, with nothing shifted, scaled or drifting at any position, and back up the same way); Chinese, Malay and Tamil at 320 px.

## Hero (home page)

The hero is two columns from 768 px: the text on the left, the picture on the right. On phones the picture comes first, then the text (the order in the page source stays text-first, so screen readers and keyboard users meet the heading first). On wide screens (1024 px and up) the text is aligned to the top so a taller picture never pushes the buttons down the first screen.

**The picture (`src/components/site/HeroKitchen.tsx`).** One box with a fixed 100 : 108 proportion (`.hero-stage`), so the space is reserved before the mascot loads (no layout shift) and everything inside is placed in percentages. It is capped to fit the first screen on wide, short windows. Inside it:

- the **mascot**: the transparent serving pose (`public/brand/mascot/a1-family-mascot-serving.webp`, 910 × 1000, real alpha, with the white tummy circle and the green A1). It is the only image file in the hero. It is loaded with `priority` (a preload link), at its real proportions, with no frame, ring, shadow or filter, and it has a description for screen readers (rewritten for the new pose in all four languages). It enters with a subtle rise and settle, floats very gently and tilts once, like a hello. No sparkles, glow or blur, anywhere.
- a flat deep-green **plate** behind it (`.hero-disc`, one flat colour) so the yellow mascot stands out from the dark band. It is a design choice, not part of the artwork: remove that one rule and element if the owner prefers the mascot on the plain band.
- a **burger** that builds itself: six layers (bottom bun, patty, cheese, lettuce, tomato, top bun) drop in one after another as the page arrives (`kb-drop`, finite, plain CSS), then the whole burger gives a small bounce now and then (`kb-bounce`).
- a **pan on a flame** (`.kitchen-pan`): four flickering flames, three wisps of steam, a pan that gives a small jolt, and a piece of chicken that is tossed up and caught (`kp-flicker`, `kp-steam`, `kp-jolt`, `kp-toss`).

The burger and the pan are **original hand-drawn vector cartoons** written as inline SVG: flat colours and dark outlines, no raster files, nothing to download, sharp at every size, and nothing that can break like a missing image. They are `aria-hidden`, cannot be focused, have `pointer-events: none`, and are not photographs and are not presented as such.

**Rules.** Only `transform` and `opacity` animate (a unit test fails otherwise). The burger's build runs once, from the first frame, in plain CSS: no script has to be ready, and it plays again each time the home page is opened, also when the visitor comes back to it from another page (the page streams in behind the loading spinner each time; a browser test covers that). The loops (flames, steam, toss, jolt, bounce) are `.motion-loop` inside one `LoopScope`, so they run only while the hero is on screen. Visitors who prefer reduced motion get the finished picture standing still: the global reduced-motion block removes the loops and lets the one-time animations end instantly.

**Not done, on purpose.** No GIF or video: none was supplied (the brief mentioned cooking GIFs, but the files that arrived were the reference pictures and the mascot images only), and a GIF would also be heavier, blurry on big screens, and could not honour reduced motion. The moving food is vector art instead. No photographs or AI-generated pictures of food are used as if they were the stall's real dishes.

**Tests.** `tests/unit/hero.test.ts` (the stylesheet: transform and opacity only, no glow or blur, the burger is finite and the rest loops only through `.motion-loop`, reduced motion; the markup: inline SVG only, `aria-hidden`, nothing sparkly, the real mascot at its real size, loops inside a `LoopScope`, the text-first/picture-first order, the top alignment on wide screens). `tests/e2e/hero.spec.ts`, in Chromium on the production build: the mascot and every hero picture really load, with the right proportions and no frame or filter; the drawn food is hidden from assistive technology, unfocusable and not clickable; the layout at 12 widths from 320 to 1920 px (no sideways scrolling, the picture inside the screen, fixed proportions, picture above the text on narrow screens and beside it on wide ones, buttons uncovered and at least 44 px tall) and on a wide, short screen; the burger really builds (starts out of sight and above its place, lands exactly in place, with in-between frames) on load and again after going to another page and back; the loops run on screen, the chicken really travels, and the loops stop when scrolled away; reduced motion; and layout shift under 0.05 on a phone and a desktop while the hero loads.

### The burger in 3D

The drawing builds itself with the first paint, as before. About half a second after it has finished, the same burger takes over as a real object (`HeroBurger.tsx` decides, `burger3d/` draws). It starts in exactly the drawing's pose, so the change cannot be seen, then says hello: it opens, turns once and closes (0.3 s pause, 1.9 s). After that:

| What the visitor does | What the burger does |
|---|---|
| Moves the mouse over the hero | Looks towards it (up to 37 degrees sideways, 11 up and down), 0.9 s, can change its mind half way |
| Scrolls | Comes apart, fully by the time it reaches the top of the screen, and closes on the way back |
| Nothing | Hops every 5.2 s (`kb-bounce`, the same loop as the drawing's) and makes a quarter turn in the air |

- **It is the drawing, in depth.** One unit in `geometry.ts` is 100 units of the drawing, `toon.ts` uses its colours, and `.kb-3d` in globals.css has the proportions of `VIEW`. Change one and the others must follow; `tests/unit/burger3d.test.ts` compares them.
- **Three flat colours per layer, light from the upper left, dark outline.** No lights, shadows, reflections or textures.
- **Frames only when something moves** (`frameloop: "demand"`): every GSAP tween calls `invalidate()`. No `useFrame` animation that runs on its own.
- **Who may see it:** motion on, WebGL 2 with a graphics chip, no data saver, more than 2 GB of memory where the browser says. If more than half of the greeting's frames take over 90 ms, or the browser takes the graphics context away, the drawing comes back for the rest of the visit.
- **What it costs:** one download of about 219 KB compressed (three.js, React Three Fiber, GSAP), asked for after the page has loaded and the drawing has finished. Under 80,000 triangles with outlines. Nothing on other pages.

## Logo and menu-tab jumps

`src/lib/page-scroll.ts` holds the two things both jumps need: `scrollTargetBelow` (pure, unit-tested: the page position that puts an element a gap, 12 px, below the bars stuck to the top) and `scrollPageTo` (a smooth glide, or an instant jump when the visitor asked for reduced motion).

- **The logo** (`SiteHeader`): on the home page of the current language (`/`, `/zh`, `/ms`, `/ta`: `splitLocale(pathname).path === "/"`) it does not navigate. A link to the same address would not scroll at all, because Next.js keeps the position of a page that is still in view. The click glides to the top instead, drops a leftover `#section` from the address with `history.replaceState` (no new history entry, no reload) and closes an open menu panel. On any other page it is an ordinary link to `href("/")`, the language's own home page, and Next.js opens it at the top (measured on the code before this work: 55 clicks from other pages, 1 to 1,500 px down, on a phone and a laptop, all landed at 0, so no extra scroll is forced after a navigation; the new test keeps checking, also in the other languages). Control-, command-, shift-, alt- and middle-clicks are left to the browser. **One exception on the home page: a page change that is still on its way.** The page the visitor is on stays up until the next one is ready, so for a moment `usePathname()` still says "home" after they pressed, say, Menu. A window-level click listener (it runs after the router has seen the click, so a link the router is taking somewhere has been cancelled by then) notes when the visitor last pressed a link to another page of this site; the note is cleared when a page arrives and goes stale after 5 s (so on a connection where the page asked for has still not arrived after 5 s, a press of the logo only glides up and that page then opens, as in the first version). Only a click that the router cancelled and that points to another path of this site is noted; in the public code the only handlers that cancel a click are the language links (which do change page) and the logo itself, so nothing can leave a stale note without a page change. If the logo is pressed inside that time it is left to go through, and the router drops the earlier move for it, as it does for any link to the home page, while the page still glides up; the last thing pressed wins (a first version swallowed that press and the Menu page then opened: the Menu page held back, 0 of 3 ended on home; with the guard, 3 of 3, and 2 of 2 on `/zh`). Feedback: on hover (mouse only) the badge tilts and swells a little and an underline grows under the name, like the links beside it; on press the whole logo dips to 97 percent and the browser's grey tap flash is off. The resting look is unchanged.
- **The menu tabs** (`MenuBrowser`): pressing a tab (the selected one again included) filters the list as before and then, once the list has been rebuilt, slides the page so the category's bold heading sits 12 px under the bars stuck to the top: the site header and the search-and-tabs bar. The offset is measured, not fixed: the bar's CSS `top` (the header's height) plus its real height, so it follows touch-sized tabs, the taller header from 640 px and a translated label that wraps; the page's own `scroll-padding-top` is the floor. (`scrollIntoView` with `scroll-margin` cannot be used: it clears only the site header, not the second sticky bar, and the page's scroll padding adds on top.) "All" goes to the first heading. The pressed tab is brought to the middle of its own sideways row by setting that row's position, never with `scrollIntoView`, which could also stop the page's scroll; a page opened on `?cat=…` shows its tab in view without moving the page. Typing in the search box, the first render and a shared link never scroll the page. Where the page ends before the heading could reach its place (a short category on a tall screen) the heading simply sits lower, still in view. The new cards come in with `Reveal`'s `enter` entrance as before; like any content that is scrolled to, a row that comes to rest in the last 8 % of the screen waits there (`Reveal` needs 8 % of the screen covered) and enters with the next scroll, which is why the entrance test in `motion.spec.ts` looks at the cards above that line.
- **Tests.** `tests/unit/page-scroll.test.ts`; `tests/e2e/logo-home.spec.ts` (29: four device classes, hash, other languages, open menu panel, keyboard, control-click, hover and press feedback, reduced motion, and four for a press while another page is still opening: English and Chinese on a laptop with the Menu page held back until the test lets it through, a phone using the menu panel, and one that checks a note that has gone stale never stops the glide); `tests/e2e/menu-tabs.spec.ts` (21: every tab, read from the page, from the top and from the very end of the page at 390 × 844, 844 × 390, 768 × 1024, 1366 × 768 and 1920 × 1080, and, with four tabs (All, the first, a middle one and the last), at 320 × 568, 360 × 800, 430 × 932, 1024 × 768 and 2560 × 1440, with the heading checked against the measured bars; repeat presses; the pill row; `?cat=`; search; a glide at normal motion, seen frame by frame, against an instant jump under reduced motion).

## Reduced motion

**The one setting (since 25 December 2026).** `data-motion="on|off"` on `<html>` is the site's single answer to "may things move?".

- **The rule** (`isCalm` in `src/lib/motion-pref.ts`): the visitor's own choice wins; without one, the site is calm only when the device asks for less motion. It is one line, so it can be changed in one place.
- **The switch**: `MotionSwitch` in the footer ("Motion & 3D", a real `role="switch"`). A visitor whose device asks for less motion sees one line saying why the site is still, and one press turns everything on for this site.
- **Before the first paint**: an inline script in the root layout (`MOTION_SCRIPT`, allowed by the page's own nonce) sets the attribute while the page is being read, so nothing starts to move and then stops. The admin follows the same setting.
- **Memory**: `localStorage` key `a1_motion` ("on"/"off"; absent = follow the device). Never sent anywhere. It applies to every page and language and reaches other open tabs. If the browser refuses to store it, it still works until the page is left.
- **In code**: `calmMotion` has the shape of `matchMedia(...)` (`matches`, `addEventListener("change", …)`), so a component can stop and start while the page is open. Tailwind's `motion-reduce:` is redefined to follow the setting too.
- **Without JavaScript** the attribute is missing: a small `@media (prefers-reduced-motion: reduce)` block for `html:not([data-motion])` follows the device, and the switch is not shown.
- **Tests**: `tests/unit/motion-pref.test.ts` (the rule, the inline script run against the same table, nothing asks the device directly) and `tests/e2e/motion-switch.spec.ts` (device setting × saved choice, reload, other pages and languages, a second tab, keyboard, blocked storage, no JavaScript, footer layout at six widths).

**What "off" does.** `html[data-motion="off"]` in `globals.css` ends all travelling and looping: animations run once, instantly; transitions are instant; smooth scrolling is turned off; `Reveal` marks everything visible; `Parallax` and the cursor accent switch off. The hero shows its finished picture standing still. The Journey timeline is the one exception to "nothing follows the scroll": it keeps its fades and its filling line (a line that fills exactly as far as the reader has scrolled is a progress bar, not an animation of its own), with every slide, zoom and drift cancelled (see "Our Journey"). Hero and mascot loops, the cursor accent and smooth scrolling are all off: nothing moves by itself. One side effect to know about when writing tests: the rule turns every transition into a 0.01 ms one, and even that takes one frame to land, so a style read in the very frame it changed can still show the old value (one frame, invisible to a visitor). Wait until the picture stops changing, as `putAt` in `tests/e2e/motion.spec.ts` does.

**Why this section matters to the owner.** On a computer where Windows "Animation effects" is off, or macOS "Reduce motion" is on, Chrome, Edge, Safari and Firefox tell every website to keep still, and this site obeys until the visitor presses the footer switch: no loops, no cursor ring, no smooth scrolling. That is the one setting that makes the desktop site look static while the phone looks alive (a phone rarely has it on). Since 25 December 2026 the footer says so and one press overrules it. The audit of 2026-12-15 found no other difference: with the setting off, a phone, a tablet, a 1366 px laptop and a 1920 px desktop run the same hero loops (`kb-bounce`, `kp-steam`, `kp-flicker`, `kp-jolt`, `kp-toss`, `float-y`), the same mascot float and hello, the same smooth scrolling and the same scrubbed Journey; the desktop even gets more (parallax, the cursor ring, hover reactions). `tests/e2e/parity.spec.ts` keeps it that way.

## Measured results

Everything below was run in the build container: Linux, a production build (`next build`, then `next start`), a local PostgreSQL 16 and **Chromium only**: desktop, plus Chromium's *emulation* of phones and tablets (screen size, pixel ratio, touch, user agent, and a CPU slowed four times for "slow phone"). There was no Safari or Firefox engine and no real iPhone or Android. Timings come from a software-rendered sandbox, so they are good for comparing two builds measured the same way and poor as absolute numbers. "main" is the site as it was before this work (commit `1cac250`), built and served the same way next to this branch. Only numbers that were actually observed are listed.

### The test suites (final code)

| Check | Result |
|---|---|
| `eslint .` | no problems |
| `tsc --noEmit` | no errors |
| Unit tests (Vitest) | 21 files, 232 tests passed (26 in `tests/unit/motion.test.ts`, 12 in `hero.test.ts`, 9 in `cursor.test.ts`, 17 in `mascot-assets.test.ts`, 3 in `brand-name.test.ts`) |
| `node scripts/check-sql.mjs` | 427 statements, no schema errors |
| Integration tests (PostgreSQL 16, as `a1_app`) | 5 files, 30 tests passed |
| End-to-end tests (Playwright, Chromium) | 194 passed in 3.8 minutes: `motion.spec.ts` 51, `responsive.spec.ts` 53, `header.spec.ts` 34, `hero.spec.ts` 23, `security.spec.ts` 19, `public.spec.ts` 8, `admin-flow.spec.ts` 6 |
| `next build` | succeeded, no warnings, 51 static pages |

The motion tests check: the timeline having its four milestones in order, scrubbed by the real scroll position (later ones waiting below, the one the reader is on fully shown, parts arriving one after another and un-arriving going back up, the gold line filling to its tip and emptying again), having no sticky stage, pill, rail or patterned panel, landing clear of the header from a `#journey-…` address, never pinning or taking over the scroll, and laid out correctly at wide, tablet, phone and 320 px widths (years alternating sides on wide screens and never touching the text; the year above its text on phones) and in Chinese, Malay and Tamil; keyboard use; no sideways scrolling at five widths; reduced motion (nothing hidden, instant scrolling, and the Journey calmly following the scroll); no loops running off screen and no animation frames while the page is still; the hero headline and the contact details being there at once; a streamed page's first screen appearing whole on a slow phone; blocks further down waiting out of sight; a block in the last pixels of the first screen being shown; menu category switches animating and menu search results not; the cursor accent never hiding the real cursor; the menu button's cross; JavaScript off; and touch phones having neither a cursor accent nor parallax. `tests/e2e/hero.spec.ts` (23 tests) covers the hero, `tests/e2e/header.spec.ts` (34) the one-line brand name, and `tests/e2e/responsive.spec.ts` (53) the screens listed under "Screens, touch and accessibility" below.

### Behaviour, measured with probe scripts on the production build

| What | main (before) | This branch |
|---|---|---|
| First screen of a page still fading 160 ms after it appears (10 loads each) | Contact: 1 of 10 on desktop, 7 of 10 on a slow phone. Menu: 5 and 8 of 10 | 0 of 10 in all six cases (Contact, Our Story, Menu; desktop and slow phone), counting every block that touches the first screen, bottom strip included |
| A block left hidden in the bottom 8 % of the first screen (7 screen sizes × 6 pages × 2 loads = 84 loads) | not measured | 0 of 84 (1 of 84 before the arrival observer: Reviews at 1440 × 900) |
| Opening `/#journey` lands on the section (16 loads each) | desktop 8 of 16, slow phone 3 of 16 in the final run (8 to 11 and 2 to 4 across runs) | 16 of 16 on both |
| Opening a milestone's address (`/our-story#journey-2019`, `/#journey-2012`) lands on that milestone with its text fully shown and clear of the sticky bars | | checked by `tests/e2e/motion.spec.ts` on both pages at 1280 × 800 with the `#journey-2019` address (one address on one screen size: the first timeline's year buttons, and the 336-landing sweep over 14 screen sizes that belonged to them, no longer exist) |
| Text contrast in the timeline, **computed from the colour values in the stylesheet** (not measured in a rendered page) | | light page: gold year and label 5.05 : 1 (large text, 3 : 1 needed), title 16.40, body 11.15, captions 5.48, source links 6.22. Dark band: year 6.75, label and links 12.00, body 11.29, captions 7.75 |

The one console message the device sweep reported (9 of the 10 profiles, home page only) is "Permissions policy violation: unload is not allowed in this document", written by Instagram's own embed scripts (`static.cdninstagram.com`). Nothing in this code listens for `unload`, and the same three Instagram scripts produce it on main (5 or 13 messages per load on either build, depending on how the embed happens to load).

### Screens, touch and accessibility (refinement round)

Production build, Chromium, phones and tablets emulated (screen size, pixel ratio, touch). "Touch screens" below means `@media (pointer: coarse)` (Tailwind: `pointer-coarse:`); a mouse gets exactly the sizes it had before.

| What | Result |
|---|---|
| Device sweep: 15 emulated device profiles × 12 pages = 180 page loads | 0 sideways scrolling, 0 console or page errors and 0 failed requests from this site, 0 broken pictures, 0 failed loads |
| Controls a finger has to hit, found under 44 × 44 px by that sweep and by the probes after it | the outlet buttons and "Show both outlets" (36 px), the menu category buttons (36), the promotions' question rows (20), the contact consent checkbox (13 × 16), the home link (36 to 40), the header links on a sideways iPad Pro (34), the footer's link lists (18 tall), the footer's "中文" and "தமிழ்" links (28 and 31 wide), "Full menu", "See the full menu" and "View full size" (20 to 24), the timeline's source links (21), Instagram and Facebook on the Contact page (24), the Instagram follow buttons (40), the map's zoom buttons (30), the home page's side dots (28). All now at least 44 px on touch screens |
| `tests/e2e/responsive.spec.ts` | 53 of 53 pass: 9 pages (home, menu, Our Story, outlets, promotions, reviews, contact, privacy, Tamil home) on a 320 × 658 phone, a 390 × 844 iPhone, a 412 × 915 Android phone, a tablet upright and sideways, and 4 pages on a 1366 × 768 laptop and a 1920 × 1080 desktop: no sideways scrolling, nothing logged or failed by this site, no broken picture, and (touch screens) every button, field, menu link, footer link, stand-alone link and zoom button at least 44 × 44 px |
| Stand-alone links on a 390 × 844 phone, 10 pages: every link that is not words inside a sentence and is under 44 px either way | none. The links still under 44 px are all words inside a sentence (for example "Privacy Policy" in the consent notice, "Contact page" in the terms) and the map's OneMap and Singapore Land Authority credit, which is third-party attribution |
| Keyboard: Tab through the home page at 1280 × 800 | the first stop is "Skip to content", the order follows the page, 30 of 30 stops show a visible focus outline or ring and none lacks one; the Menu page also starts at the skip link |
| What the home page downloads on a phone | 9 image requests: the mascot 33 KB (AVIF, sized to the screen), the menu board banner 76 KB (the file is 2000 px wide and is never enlarged), everything else 21 KB or less; the picture inside the closed "view full size" box is not downloaded until it is opened. The Menu page: 28 image requests, mostly 4 to 5 KB (AVIF) |
| Text contrast, computed from the stylesheet colours (not measured in a rendered page) | hero headline 16.40 : 1, hero paragraph 10.84, button text on yolk 12.00, eyebrow 12.00; the timeline's values are above |

### Speed, final build against main

Final build (after the refinement round), served next to main (`1cac250`, built the same way) and measured in alternation. Desktop is Chromium at 1280 × 800; "slow phone" is a Pixel 7 emulation with the CPU four times slower. Single page loads unless a count is given. Times are from a software-rendered sandbox: good for comparing the two builds, poor as absolute numbers. A "median" below is the middle load after sorting; with an even number of loads it is the upper of the two middle ones.

| | main | This branch |
|---|---|---|
| JavaScript loaded per page (decoded), six pages | 501 to 681 KB (154 to 208 KB gzipped) | 506 to 687 KB (156 to 210 KB gzipped): **+5 to +7 KB, +2 to +3 KB gzipped** |
| Home page, desktop: what is downloaded before the reader scrolls | 465 KB: HTML 29, JavaScript 170, CSS 19 (2 files), fonts 155, 7 pictures 79 | 486 KB: HTML 33, JavaScript 172, CSS 23 (3 files), fonts 155, 7 pictures 90 (the mascot is 20 KB) |
| Home page, slow phone: the same | 440 KB, 7 pictures 53 KB | 459 KB, 6 pictures 62 KB (the mascot is 24 KB) |
| Home page HTML | 167,881 bytes (29,362 gzipped) | 192,472 bytes (33,716 gzipped). The hero's drawn food is about 7.6 KB of it; the page carries its markup twice (once as HTML, once in the data the page streams with it) |
| Animation frames scheduled while a page sits still (2 s) | 0 | 0 on all six pages, desktop and slow phone |
| Layout shift (CLS; 0.1 or less is good) while a page loads, six pages | desktop: 0, except Reviews 0.0754 and Contact 0.0005; slow phone: 0 on all six | desktop: 0, except Contact 0.0005 (Reviews 0 in this run and 0.0754 in an earlier one: on a short page the footer jumps into view when the spinner is replaced, which main does too); slow phone: 0 on all six |
| Layout shift after scrolling through the whole page, home on a slow phone | 0.0513 (one push) | 0.1538 (three pushes of 0.0513). Each push is the footer being moved down about 9 seconds in, when Instagram's own embed grows; how many pushes happen varies from run to run on both builds (an earlier run was the other way round: one here, three on main). Nothing in this code moves the footer |
| First contentful paint, median of 8 alternating loads, desktop | Home 152, Menu 132, Contact 96, Our Story 112 ms | 128, 136, 96, 112 ms |
| First contentful paint, median of 6 alternating loads, slow phone | Home 224, Menu 224, Contact 196, Our Story 236 ms | 224, 216, 216, 224 ms |
| Opening `/#journey` lands on the section (16 loads each) | desktop 10 of 16, slow phone 2 of 16 | 16 of 16 on both |
| Slow frames (over 50 ms) in one scripted scroll through the whole page | Home: 3 of 218 on desktop, 1 of 272 on a slow phone; every other page 0 | Home: 0 of 228 on desktop, 4 of 272 on a slow phone; every other page 0 |

**When the page's content appears (the one cost found).** Every page streams in behind the loading spinner, and the content replaces the spinner as soon as React's reveal code runs. That code waits up to 300 ms if the browser has already painted the spinner, to avoid a flash, so the main heading appears either at about 130 ms (the content was ready before the first paint) or at about 410 ms (a paint came first). This is React's own behaviour (the late case is a 295 ms timer inside React's `$RC` function, found by logging timers) and it is the same on main. It is a race between the browser painting and the browser finishing the page's inline scripts, so a bigger page loses it more often. Measured with 40 alternating loads each on desktop:

| Page | content revealed late (over 250 ms): main | this branch | the usual case |
|---|---|---|---|
| Home | 13 of 40 (33 %) | 22 of 40 (55 %) | main 138 ms, this branch 128 ms (median) |
| Contact | 9 of 40 (23 %) | 12 of 40 (30 %) | 110 and 109 ms |
| Menu | 16 of 40 (40 %) | 14 of 40 (35 %) | 128 and 138 ms |

So the home page, which carries the hero's drawn food and the rebuilt timeline (+25 KB of HTML), was revealed late about 20 percentage points more often on a fast local connection; the other pages are unchanged. With 40 loads each the home page's difference (22 against 13) is suggestive rather than conclusive: a gap this large would turn up by luck about 7 times in 100 (Fisher's exact test, p = 0.07), while Contact (p = 0.61) and Menu (p = 0.82) show no difference. The mechanism, a bigger page finishing its inline scripts later, points the same way as the numbers. The browser's own "largest contentful paint" for the home page shows the same two-humped pattern on this branch, where the element is the main heading: on desktop 4 of 8 loads at 120 to 180 ms and 4 of 8 at 436 to 456 ms; on a slow phone 2 of 6 at 308 to 324 ms and 4 of 6 at 624 to 700 ms. On `main` the browser reported a small paragraph (`p.text-sm`) as the largest paint, not the heading, so the two builds are not measured on the same element; its figures were: desktop, all 8 loads at 140 to 272 ms (middle value 160), slow phone 424 to 648 ms (middle value 468). With so few loads, and values that fall into two clumps, a median says little here (the probe's own "median" for the branch's 8 desktop loads, 436 ms, is simply the first of the late loads): use the late-reveal rates in the table above as the measure of the cost, not these numbers. On a real network the content usually arrives after the first paint on both builds, so the gap between them should be smaller there; this was not measured. Making it go away would need a smaller home page (less markup and less streamed data), or dropping the loading spinner, which would change how every page opens: neither was done.

Not measured: real devices, real networks, battery, Lighthouse scores.

## Decisions and things deliberately not done

- **No smooth-scroll library (Lenis or similar).** Native CSS smooth scrolling gives smooth anchors, and the browser keeps real scroll physics (wheel, trackpad, touch momentum). A library takes over the scroll, fights the Leaflet map and dialogs for wheel events, and breaks the "never hijack scrolling" rule.
- **`data-scroll-behavior="smooth"` on `<html>`** is needed so Next.js stops animating its own scroll-to-top.
- **No scroll-snap.** It makes scrolling feel forced.
- **No split-text effects** (rule 11).
- **No counters.** Only three genuine numbers appear on the site (2000, 26 years, press mentions) and a year must never count up.
- **No animated dividers or page-transition wrapper.** They would change the design, double up with `Reveal` and put the largest paint at risk.
- **No sliding pill under the menu category tabs**, to avoid any chance of an invisible selected tab.
- **No generated mascot art.** The serving pose is cut out of the sticker sheet the owner supplied (see `docs/ASSETS.md`), not invented. The blink overlay is drawn from measured eye positions of the badge artwork, so it is not used on the serving pose.
- **No GIF or video in the hero** (see "Hero (home page)").
- **No year-jump navigation on the timeline.** The references show none, and it belonged to the sticky-stage design that was removed.
- **No stall or menu board photo is used as a milestone photo.**
- **Bigger tap targets on touch screens only.** The 44-pixel minimum is applied with Tailwind's `pointer-coarse:` variant (a screen whose main pointer is a finger), so a mouse user sees exactly the layout they had before. Stand-alone links and buttons were enlarged; a link written inside a sentence keeps the size of its text (the same exemption WCAG 2.5.8 gives), because stretching it would break the line.
- **The custom cursor accent is brand-coloured but stays a ring.** It is yolk with a thin dark edge so it can be seen on cream and on charcoal, and it grows (never shrinks) over links and dish cards. It is not drawn at all on touch screens, with reduced motion, or without a mouse.

## Known limitations

- **Tested in Chromium only** (desktop and mobile emulation). Safari and Firefox, and real iOS and Android devices, were not tested. Scroll behaviour on iOS is native, which is why the design avoids scroll-linked tricks on touch.
- **The Chinese, Malay and Tamil wording** of the hero mascot's description (`home.hero.mascotAlt`, rewritten for the new pose) is an unreviewed draft: have fluent speakers check it.
- **There is no page-transition animation.** When a page opens (a full load or a link click inside the site) its first screen simply appears; only content further down animates in as it is scrolled to. Landing on a `/#section` address still fades in the blocks of the section it lands on, exactly as before this work (not changed).
- **Caused by this work, measured, not fixed:** the home page's content appears late (after about 400 ms instead of about 130 ms) in 55 percent of desktop loads on a fast local connection, against 33 percent on `main`. It is React's own 295 ms reveal timer winning a race that a bigger home page loses a little more often; see "Speed, final build against main" above. Real networks were not measured.
- **Small links that are not ours:** the "OneMap © contributors | Singapore Land Authority" credit in the corner of the outlet map is a third-party credit that OneMap requires (see the comment in `OutletMap.tsx`) and keeps its small size; the zoom buttons beside it were enlarged to 44 pixels on touch screens.
- **Pre-existing, not caused by this work:** while a page streams in behind `[lang]/loading.tsx`, its content is held in a hidden wrapper that a script reveals; with JavaScript switched off the visitor sees only the spinner. The motion layer itself never hides anything without JavaScript.
- **Pre-existing, third party:** Instagram's own embed grows a little after it loads (640 → 683 px in testing), which can push the footer once. The same shift was measured on the live `main` build. Its loading placeholder used to pulse for ever if Instagram could not load; it now pulses five times and rests.
- **Pre-existing:** on a very short page (for example Reviews with few reviews) the footer moves into view when the loading spinner is replaced, a layout shift of about 0.075 at first paint. The same value was measured on `main`.

## Adding a new animation

1. Check rule 1: what does it tell the reader? If nothing, don't.
2. Use the tokens (`var(--dur-*)`, `var(--ease-*)`, `--dist-*`), never ad-hoc numbers.
3. Prefer a `Reveal` variant or an existing `data-*` hook before writing new CSS.
4. Animate `transform` and `opacity` only. **In Tailwind v4, `translate-*`, `scale-*` and `rotate-*` utilities set the separate `translate`, `scale` and `rotate` properties**, so a hand-written `transition-[...]` list must name those, not `transform` (a mistake of this kind made some transitions snap during development and was fixed).
5. Loops need `LoopScope`/`.motion-loop` (paused until on screen) or a finite iteration count. The pause rule is written `.motion-loop.motion-loop` on purpose: a loop sets `animation` as a shorthand, which resets the play state to "running", so a single-class pause rule loses to any loop that comes later in the stylesheet (found by `tests/e2e/hero.spec.ts`: the hero's flames kept running off screen until the class was doubled).
6. Decoration: `aria-hidden`, `pointer-events: none`.
7. Add it to the calm version (`html[data-motion="off"]` in `globals.css`) if it is not already neutralised by the catch-all rule, and use `calmMotion` in scripts.
8. Add a check to `tests/e2e/motion.spec.ts` when there is behaviour to protect.

## Files

`src/lib/motion.ts`, `src/lib/journey-scroll.ts`, `src/lib/mascot-assets.ts`, `src/components/site/{scroll-engine.ts, Reveal.tsx, Parallax.tsx, SectionHeading.tsx, Mascot.tsx, LoopScope.tsx, HeroKitchen.tsx, JourneyTimeline.tsx, CursorFollower.tsx, HomeScrollUI.tsx, HashScroll.tsx}`, `src/components/ui/SuccessCheck.tsx`, `src/app/globals.css` (tokens and every motion rule), `scripts/build-mascot.mjs`, `tests/unit/{motion, hero, cursor, mascot-assets, brand-name}.test.ts`, `tests/e2e/{motion, hero, header, responsive}.spec.ts`.
