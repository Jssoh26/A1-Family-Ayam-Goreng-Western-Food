# Home-page hero animation (retired)

**Status (Dec 2026):** the home-page hero no longer shows this loop. The owner asked for the mascot hero back (the A1 Family chick beside the headline, no stall photograph behind it), so `HeroReel.tsx` was removed and the files under `public/brand/hero/` are no longer used by any page. They are kept, with the generator in `scripts/hero-reel/`, in case the owner wants the loop back. The rest of this page describes how the loop was built.

**The hero today** is the simple mascot beside a burger that builds itself and a sizzling pan, all drawn as inline vector art (`src/components/site/HeroKitchen.tsx`). It is described, with its tests, in `docs/MOTION.md` under "Hero (home page)".

The loop was a 12-second, muted, seamless video shown next to the headline (the component was `src/components/site/HeroReel.tsx`; see git history before the "Public navbar" commit).

## What it is made from

It uses only the owner's genuine photos:

- `public/brand/stall-front.jpg`
- `public/brand/menu-board-stall.jpg`
- `public/brand/menu-board-closeup.jpg`

There are no AI-generated or stock images. The animation is slow pans and cross-fades between those photos. The A1 Family logo badge on top of the video is a normal image added by the component, so a logo change doesn't need a new video.

## Files

| File | Size | Used for |
|---|---|---|
| `public/brand/hero/hero-poster.webp` | ~52 KB | First frame. Shown immediately and kept when the video can't play. |
| `public/brand/hero/hero-480.mp4` | ~0.4 MB | Screens narrower than 640 px |
| `public/brand/hero/hero-800.mp4` | ~0.8 MB | Wider screens |

## Behaviour

- **Loading:** the poster renders at a fixed 4:3 ratio, so nothing shifts while the page loads. The video is requested only after the page has loaded and the browser is idle.
- **When it doesn't play:** with "reduce motion" switched on, or with Data Saver, only the poster is shown. If the video fails, the poster stays.
- **Pausing:** it pauses while off screen. A visible button pauses and resumes it (WCAG 2.2.2), and the choice is remembered for the visit.

## Re-rendering it (developers)

`scripts/hero-reel/reel.html` computes every frame as a function of time, so the loop has no jump.

1. Render the frames (Playwright's Chromium):

   ```bash
   node scripts/hero-reel/render.mjs 24 /tmp/a1-hero-frames
   ```

2. Encode the two sizes and the poster. These are example settings: the first matches the note in `render.mjs`, and the others may need tuning to reach similar file sizes.

   ```bash
   ffmpeg -framerate 24 -i /tmp/a1-hero-frames/f%04d.png -c:v libx264 -crf 25 -preset veryslow -pix_fmt yuv420p -movflags +faststart -an public/brand/hero/hero-800.mp4
   ffmpeg -framerate 24 -i /tmp/a1-hero-frames/f%04d.png -vf scale=480:-2 -c:v libx264 -crf 27 -preset veryslow -pix_fmt yuv420p -movflags +faststart -an public/brand/hero/hero-480.mp4
   ```

   For the poster, convert frame `f0000.png` to WebP (quality ~80).

To use new photos, change the `src` values in `reel.html`. Use only genuine photos of the business.
