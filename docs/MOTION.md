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

`tests/unit/motion.test.ts` reads the two CSS rules and fails if the floor ever stops covering the reading-line distance (checked from 480 to 1366 px tall stacked and 620 to 2160 px tall wide), and a 400-case property test checks that the clicked milestone is current and the next one is not.

**No photos exist for the milestones**, so the stage is typographic (the year and its date label). If an admin attaches a photo to a milestone, the stage shows it with a wipe and the list shows the same photo in its text column (with its caption and credit). No stall or menu board photo is ever attached to a year automatically.

**Mascot.** The badge on the stage nods at each new milestone and waves at the last one ("Today"); skipped under reduced motion.

**Accessibility.** The stage is decoration (`aria-hidden`); every milestone's text is in the page, in order, in every layout. Past / active / upcoming styling applies only once the script has run, so without it everything is plainly visible.

## Reduced motion

`@media (prefers-reduced-motion: reduce)` in `globals.css` ends all travelling and looping: animations run once, instantly; transitions are instant; smooth scrolling is turned off; `Reveal` marks everything visible; `Parallax` and the cursor accent switch off. The timeline still tracks the reader, because that is information, not decoration.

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
