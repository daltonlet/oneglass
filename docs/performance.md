# Keeping glass cheap

On 2026-12-22 the showcase lagged badly on an iPhone 17 Pro Max: 68–79 fps in the lab and controls, where the same page without glass ran at 121. Nothing in the glass's look was the cause. Work was being done for glass that had nothing to do. This page says what happened, the rules that keep it from happening again, and how to check.

## What happened

| Cause | Why it was expensive | Fix |
| --- | --- | --- |
| Two loading spinners, one of them invisible inside the Save button | Each of a spinner's eight spokes counted as a change to the page on every frame. In under a second they filled the engine's log of recent changes, and once that overflows, every lens has to assume the whole page changed. Each change also re-measured all 94 lenses. | A frame's animations are joined into about one change. Animations that only repaint don't re-measure lenses. Hidden and far-off ones are skipped, and the hidden spinner is paused. |
| Glass beside a spinner | One change anywhere made the shared page read stale, so a button next to the spinner read three screens of page on every frame. | A lens keeps the shared read unless something changed under it, and otherwise reads only its own area. |
| Twenty or more slider thumbs scrolling in together | All painted in one frame, each into a texture 29 times the area it showed. | At most four first paints a frame, with margins that start small and grow only for lenses that move. |
| Six `fixed` lenses over demo panels | Each ran a worker, a WebGL context and a scroll sampler, even many screens away: 7–10 fps everywhere on the page. This was added while fixing something else. | `fixed` glass that scrolls with the page runs only near the screen. |

| Section, on the iPhone | Before | After | No glass |
| --- | --- | --- | --- |
| Lab | 79 fps | 114 fps | 121 fps |
| Controls | 68 fps | 112 fps | 121 fps |

Single passes on a phone that slows as it warms, so read them as approximate.

## The rules

1. **Glass at rest costs nothing.** No reads, repaints or draws unless something under that lens changed. Not "a little": the cost is multiplied by every lens on the page.
2. **Cost follows what's on screen, not what's on the page.** Anything per frame that loops over all lenses, all animations or all elements is a bug waiting for a bigger page.
3. **One frame, one change.** Whatever animates, however many elements it has, should reach the lenses as about one change a frame. Never let routine work overflow the change log (128 entries): past it, everything repaints.
4. **Hidden means free.** Something transparent, hidden, off screen or covered must not wake glass. In CSS, pause the animations of parts that aren't showing.
5. **Spread out first paints.** Many small lenses arrive together (a settings panel, a list). Don't paint them all in one frame, and size textures to what the glass shows.
6. **A renderer of its own is expensive even when idle.** Workers, contexts, samplers and timers start near the screen and stop away from it.
7. **A fix that adds standing work needs its own measurement**, on parts of the page it wasn't meant to touch. The six demo lenses made their own panel faster and every other section slower.
8. **Read what the glass shows, not what it might show next.** A moving lens gets a wide margin so it can glide over a sheet already painted. When what's under it changes every frame anyway, that margin is repainted every frame too: give it a tight one (`steady`).
9. **What moves with the glass isn't a change under it.** A button melting into its menu, or a bar fixed to the screen while a menu scrolls with the page, should cost a repaint only when it passes under the glass (`covered`, `DisplayList.stuck`). A header or tab bar behind the glass isn't painted into its backdrop at all (`bars.ts`).

## The controls

Dragging a slider's thumb moves its fill, and flipping a switch fades its color, so the page under the lens changes on every frame. Each time, a sheet with a 160 px margin was read and painted again, about 2 MB for a 60 × 40 thumb. In real desktop Safari, over 3 s drags (2026-12-23):

|                       | Before                      | After                      |
| --------------------- | --------------------------- | -------------------------- |
| Slider                | 120 fps, 443 ms/s, 247 MB/s | 120 fps, 109 ms/s, 14 MB/s |
| Switch                | 119 fps, 167 ms/s, 74 MB/s  | 119 fps, 105 ms/s, 14 MB/s |
| Segmented control     | 120 fps, 56 ms/s            | 120 fps, 104 ms/s, 4 MB/s  |
| The showcase's slider | 79 fps, 41 ms at worst      | 115 fps, 17 ms at worst    |

(ms/s is the page thread's time for flowing glass.) Three things helped: tight sheets under steady change, reading only what changed inside the control, and keeping React from rendering the whole lab for each step of its slider. The segmented control costs more than it did: its selection is now drawn as a lens for the whole drag, at just under 1 ms a frame.

Some of the lag was never cost. The switch's thumb trailed the finger on an overdamped spring, which felt slow at 120 fps. It's under the finger from the first pixel now.

An open menu was the other case: over the showcase it repainted on nearly every frame of a scroll (333 ms and 333 MB in 2 s), because the bars, fixed to the screen, move against a menu that rides with the page. Clear of the bars that's 24 ms and 11 MB now. While it passes over one it has to follow, at 361 ms and 188 MB.

### Panels

What opens over the page was the other half of the lag on phones (2026-12-23):

- **Safari runs `linear()` easings on the main thread.** Our springs were `linear()` easings, so a menu or sheet moved at the page's rate and stopped whenever the page was busy. `springTransform` writes the spring out as keyframes, which the compositor runs: frozen for 1.5 s partway through opening, the page still showed the menu and the sheet arriving (iOS Simulator). `tests/panels_browser.py` fails on a `linear()` in a panel.
- **Glass that blurs everything doesn't need a sharp backdrop.** Panels read the page at 1 pixel per CSS pixel when all of it is blurred by 2 px or more (`backdropDetail`; it was 4, which left out dark panels, whose clear layer is blurred by 2.2). Buttons and clear glass keep every pixel.

Worst frame over the first, second and third opening in real desktop Safari, with the springs already on the compositor:

|       | Full backdrop   | Coarse backdrop |
| ----- | --------------- | --------------- |
| Alert | 59, 30, 30 ms   | 39, 28, 20 ms   |
| Sheet | 37, 33, 28 ms   | 22, 26, 18 ms   |
| Menu  | 53, 20, 23 ms   | 21, 13, 13 ms   |

An opening sheet had uploaded about 40 MB. An alert's first frame is still long, mostly outside our own calls, and isn't explained.

Thumbs stay on the page thread on purpose. Moved by the compositor, a thumb would run ahead of the glass drawn in it, and the labels it bends would trail. They get cheaper frames, and the touch display boost, now held while any glass exists rather than only fixed glass. With Safari's 60 fps flag on (its default), a thumb under a finger still moves at 60; panels don't.

### Bars and panels

An app's page with a sticky header, a tab bar, and a sheet with glass fields in it ran at 24 fps in Safari while the page moved behind the open sheet (0.4.0, 2026-12-23). Four causes, none of them the glass itself:

- **Glass in a sheet woke its neighbors.** A lens in a panel redraws when glass around it does. Two fields side by side each counted as the other's surroundings, so they drew for each other for as long as the sheet was open: 187 MB of uploads in 1.2 s with nothing moving. Now glass tells others where it drew, and only a lens that shows it there redraws.
- **Bars were part of the page.** A header stays put while the page moves, so a backdrop with one painted into it was wrong at every scroll position. A sheet repainted all of its backdrop every frame, and a button passing under the header read three screens of page. Now bars are painted once each, and the renderer lays them over the page's picture where they are now (`bars.ts`). What changes inside a bar repaints that bar.
- **Glass on a panel's glass went the long way.** Each field read the page, painted it, copied the panel's glass out of WebGL into a canvas, and uploaded the result. Now the panel's glass stays on the GPU and the fields sample it there.
- **Slow frames caused slower ones.** Backdrops that change every frame get a small margin, but "every frame" was judged by time. Past 50 ms a frame it no longer counted, and the wide margin made the next frame slower still.

A select in that sheet added two more:

- **Its button drew on under the open menu,** and every resize of its canvas counted as a change in the sheet, so each field repainted as the select opened and closed.
- **The menu read the whole sheet again to refract it,** glass included, and a frame late: the sheet's own glass slid along with the page inside the select. Now the menu lays the sheet's backdrop, its glass, its content and its fields on the GPU, in that order, after they have drawn.

The same page in Safari's WebKit (500 × 820 @2, production build, two runs or more; opened by script, without a press, which turned out to matter: see below):

|                               | 0.4.0              | Now                |
| ----------------------------- | ------------------ | ------------------ |
| Scrolling the page            | 88–98 fps          | 104–114 fps        |
| Opening the sheet             | 38–47 fps          | 80–82 fps          |
| Sheet open, nothing moving    | 187 MB in 1.2 s    | 0 MB               |
| Sheet open, page moving       | 24 fps             | 67–76 fps          |
| Opening a select in it        | 105 fps, 122 MB    | 119–120 fps, 10 MB |
| Select open, nothing moving   | 176 MB in 1.2 s    | 0 MB               |
| Select open, page moving      | 17 fps             | 50–55 fps          |
| Closing it                    | 100 fps            | 117–119 fps        |

It looks the same: no pixel of the page or the sheet, light or dark, is more than 8 levels of 255 from 0.4.0, and the select's glass is within 6.

Then a finger found two more, on `playground/bars.html` in the same WebKit (440 × 860 @2, shaders never compiled before, median of 3 or 4 loads):

- **A press repainted the sheet.** A pressed button writes its own style on every frame of its spring. Each write counted as a change in the sheet, so every field, and the menu opening over the button, painted and uploaded again on every frame. A change that stays inside other glass, in a box the layout hasn't moved, is now no news to the glass around it, which never shows it.
- **The first opening compiled its shaders.** Laying layers, copying the panel's glass and measuring its tone each have a shader of their own, first used as a panel opens. Now they're started in idle time and rehearsed once with a small draw, on pages with glass in a dialog or popover (`warmMover`). Compiling is asked about, not waited for: that also took the renderer's own start from 250 ms in one frame, half a second after the page loads, to about 40.

| Tapping a select in the sheet | Before             | Now               |
| ----------------------------- | ------------------ | ----------------- |
| First opening, frames missed  | 54 (one of 104 ms) | 7 (one of 40 ms)  |
| Later openings, frames missed | 44                 | 3                 |
| Uploads for one opening       | 245 MB             | 8 MB              |
| First frame of the first sheet | 155 ms            | 35–50 ms          |

Every opening still started with a frame of about 28 ms, most of it handing the sheet's content to WebGL in three layers. Painting those in memory instead made it slower (36 ms) as long as each held the whole sheet; see the next part.

Then a select with a glass search field, as an app builds one from `GlassPopover` and `GlassSearchField` (2026-12-25). It dropped about 45 frames on every opening from a sheet, where a plain select dropped 2. The field is glass on the list's glass on the sheet's, and all three change size while the list opens:

- **The list read the whole sheet again on every frame.** The button beside it springs back for half a second, and each step was a change in the sheet: 55 repaints, 124 MB. Changes that stay inside other glass now wait until the list has opened (`later`).
- **The field read the list again at every size.** A panel that grows by a transform takes its content along, so the last picture is scaled with it, and read again before it gets soft and once at rest.
- **The list painted all of the sheet to begin with.** Now it's what the list will lie on once it's open (`openBox`). Layers of that size are faster in memory: about 1 ms each to WebGL instead of 4.
- **The field was drawn again on every frame.** Lenses in motion share one WebGL canvas, and Safari takes as long to copy a small lens out of it as the whole canvas is large. So one copy less counts for more than what the copy holds, and the shared canvas has to stay small. A field in a list that's growing is now drawn about ten times a second; its last picture grows with it meanwhile.

The same app page in Safari's WebKit (440 × 860 @2, production build, 3 loads), frames missed at 120 Hz:

| Opening a select with a search field | 0.4.2                      | Now                      |
| ------------------------------------ | -------------------------- | ------------------------ |
| In a sheet, first                    | 43–46                      | 7–11                     |
| In a sheet, later                    | 44–48                      | 6–8                      |
| In a sheet, engine and uploads       | 344–353 ms, 152–160 MB     | 66–73 ms, 6 MB           |
| On the page, first                   | 12–15                      | 9–11                     |
| On the page, later                   | 6                          | 5–7                      |
| On the page, engine and uploads      | 128–133 ms, 47 MB          | 60–70 ms, 3.5 MB         |

With no glass at all it misses 1 or 2. What's left is mostly copying. Measure with the Simulator shut down: a page running in it takes frames from this one.

Then the user's recording of the same list on their iPhone (2026-12-26, dark): nothing for 160 ms, then the list at 92 % of its size with a blurry circle for its glass. The numbers above are from light pages, where neither of the first two causes shows:

- **The sheet's shadow took 28 ms.** It's 50 px wide in dark mode, and Safari blurs shadows on the CPU in canvases that are kept in memory. The wait showed up in the first `texImage2D` after it, not in the painting. Wide shadows are now painted small, once, and scaled up (`softShadow`).
- **Dark panels read the page at full detail** (`backdropDetail`, above).
- **The browser didn't wait for the first frame.** An animation starts at the beginning of the frame that created it, and Safari runs it without the page. So the list had grown for 160 ms by the time it was drawn. Popovers now start to grow in the frame after (`afterFirstFrame`), with animations created then.
- **The first picture of the glass was tiny.** Glass is drawn for the size it has, 18 px at first, where rounded corners make a circle. While the page is late the browser scales that up. A panel under a quarter of its size is now drawn as it will be at rest, and once two frames come more than 40 ms apart it keeps that one picture until it has opened (`growths` in `index.ts`). Then there's nothing to draw while it grows: in the Simulator the frames after the first went from 70–90 ms to 16.

At first the animations were created at once and held back by their `startTime`. That looked right in the Simulator, but on the iPhone the rows stayed at their first step until the end: invisible for a beat, then (without their fade) too large and suddenly right. WebKit does that with its threaded animations flag on. A stand-in now holds the panel instead, and nothing moves a start time (`menu_browser.py` checks).

In Safari's WebKit on a Mac, dark (440 × 860 @2, two rounds of 2 loads of 3 openings, the second with the packed 0.4.4), frames missed at 120 Hz:

| Opening                                 | 0.4.3         | 0.4.4       |
| --------------------------------------- | ------------- | ----------- |
| A select with a field in a sheet, first | 15–19         | 9–10        |
| The same, later                         | 10–13, 17 MB  | 6–7, 4.7 MB |
| A plain select in a sheet               | 3–5, 8.2 MB   | 0–1, 0.9 MB |
| A select with a field on the page       | 6–9, 6–7.6 MB | 5–8, 2.2 MB |

The last one misses about as many as before, but elsewhere. In light mode its longest frame grew from 24 to 38 ms, and it's now within 50 ms of the tap, before the list shows at all. While the list grows there's one frame of 17 ms, where there were two of 16–25.

A fast Mac never showed the circle. The Simulator does, at its own slow pace: tap, record with `simctl recordVideo`, and look at the frames one by one.

Two ways to be fooled here, both of which happened: opening things by script skips the press, and macOS keeps compiled shaders on disk, so after a few loads a first visit can't be reproduced unless the shaders' source changes.

Then scrolling inside a sheet (2026-12-26). Every field in it was drawn again on every frame of a scroll, for a picture that had barely changed. The pictures ride along with their fields, so what matters is what lies beneath and stays behind:

- **A sheet with a background of its own** (an app's own CSS sheet, 80 % opaque or more). The glass shows that background and what scrolls with it, so its picture stays right at any distance: measured, within 0.6 levels of 255 on average. It's kept while the scroller moves (`coveredIn` in `carried.ts`), and drawn when the scroll has rested for 100 ms, only if something else changed or an edge had cut it off. A field coming in from behind the edge is drawn at most every 100 ms.
- **A sheet of glass** (`GlassSheet`). The page shows through it, so a kept picture drifts: in dark mode by 5, 9 and 13 levels after 16, 32 and 64 px, and up to 35 in one field. So the fields take turns, the longest waiting first (`turns`): each about every 40 ms, which is a fifth of them in a frame at 120 Hz and up to half when frames are late. At 500 px a second they trail by 5 px on average, and at 1,500 by 13. A field that was last drawn at the scroller's edge doesn't wait: it had the bare page beside the panel in it, and in the Simulator the page's text could be seen sliding in with it.
- **Glass over a picture** (chips scrolling over a photo) is drawn on every frame, as before.
- **Glass on the page under a sheet** was drawn whenever something scrolled in the sheet over it. It never shows that, so now it isn't (`liesOver`).

The same app page in Safari's WebKit (440 × 796 @2, production build, the second of two scripted scrolls of 2 s through a sheet with 11 or 12 glass fields):

| Scrolling                               | 0.4.4                                  | 0.5.0                     |
| --------------------------------------- | -------------------------------------- | ------------------------- |
| The app's own sheet, light              | 73 fps, 48 late frames, 279 MB         | 120 fps, 0 late, 0 MB     |
| The app's own sheet, dark               | 71 fps, 60 late frames, 326 MB         | 120 fps, 0 late, 0 MB     |
| `GlassSheet`, light, main thread        | 120 fps, 211 ms, 816 draws             | 120 fps, 83 ms, 335 draws |
| `GlassSheet`, dark, main thread         | 120 fps, 161 ms, 820 draws             | 120 fps, 81 ms, 336 draws |
| A sheet with no glass over the page's   | 120 fps, 654 ms, 53 MB                 | 120 fps, 14 ms, 0 MB      |

(Late: over 20 ms.) `bars_browser.py --only carried` counts the work and compares every field with a full repaint afterwards, and as it comes in from the edge.

What counts as a bar: a `fixed` or `sticky` element with a positive `z-index`, on its own rather than inside something transformed, translucent, filtered or cut off by a scroller. For glass on the page it also has to cover less than half the screen. Everything else is painted as before.

Left: with the page moving, a sheet's glass still draws at full size each frame, and so does the glass of a select open over it. Without any of our glass the same page runs at 112–114 fps. `tests/bars_browser.py` counts the work (the list with a search field is its `search` part).

## A landing page

A portfolio's home page with one glass header lagged on 0.6.0 (2026-12-26): a dot grid, bars that breathe, a wall of logos that swap with a blur, counting numbers and rows of quotes drifting past a mask. Its glass was painting nearly all the time, even with the page at rest. Main-thread time spent painting fixed tiles, ms per second, in a WebKit window (M3 Max, production build, five seconds at each stop, one run each, the two builds one after the other, layers included):

| Under the header | 1440 × 860: 0.6.0 | now | 440 × 796: 0.6.0 | now |
| --- | --- | --- | --- | --- |
| Dot grid and bars | 214 | 3 | 98 | 5 |
| Logos | 516 | 11 | 194 | 13 |
| Counting numbers | 120 | 3 | 33 | 10 |
| Quotes | 112 | 1 | 78 | 1 |
| Scrolling the whole page | 180 | 28 | 60 | 19 |

Frames per second in the same window with WebKit's 60 fps limit off (120 Hz display), and how many frames took over 12.5 ms:

| | 1440 × 860: no glass | 0.6.0 | now | 440 × 796: no glass | 0.6.0 | now |
| --- | --- | --- | --- | --- | --- | --- |
| Dot grid and bars | 120 (1) | 120 (101) | 120 (2) | 120 (0) | 120 (0) | 120 (1) |
| Logos | 120 (0) | 70 (220) | 120 (6) | 120 (0) | 116 (25) | 120 (11) |
| Counting numbers | 120 (0) | 108 (61) | 120 (20) | 120 (0) | 119 (5) | 120 (1) |
| Quotes | 120 (1) | 120 (42) | 120 (0) | 120 (1) | 120 (1) | 120 (0) |
| Scrolling the whole page | 119 (2) | 107 (56) | 119 (11) | 120 (2) | 117 (14) | 120 (3) |

The phone's size on a Mac isn't a phone: these say the glass keeps up there, not that an iPhone holds 120.

Uploads over the logos went from 105 to 28 MB/s, and from 26 to 11 at the phone's size. Give a stop like that at least five seconds: which logos swap is random, and one-second windows read anything from 31 to 110. Scrolling now includes repainting sections as they're revealed, which 0.6.0 left out of the glass (below).

Each cause was confirmed by taking that one thing out of the page:

- **Filters that do nothing.** An entrance that animates `filter` leaves `blur(0px)` on its element for good. WebKit's canvas has no `filter`, so each such element was painted apart, read back and blurred by nothing, in every tile that met it. `activeFilter` drops what changes nothing.
- **One gradient per dot.** A dot grid was some 2,700 radial gradients a tile, most of them out of the canvas. Repeats are drawn only where they show, and as a canvas pattern where a repeat is whole pixels (`drawPattern`).
- **Layers refused for no reason.** What a long `transform` animation moves under fixed glass is meant to be a layer (`promoted.ts`), or its tiles repaint for as long as it runs. Three things ruled that out though they make no difference to the glass: a masked parent (the reader drew no masks then; now the worker fades the layer with it), an animated pseudo-element (nor transformed pseudo-elements), and a headline nearby, whose text was taken to reach a whole font size past its letters (107 px here).
- **Layers drawn too often.** The page's frame, the layer's own wake and the sampler's two reads each drew it a little further on: about four times a page frame (`LAYER_GAP_MS`).

- **Whole tiles for a small change.** A tile is as wide as the glass, so a logo blurring as it swaps painted and uploaded 2.5 MB at every step for a cell of 190 px. Where what changed is known by element, only where it was painted and where it paints now is painted again (`partOf` in `fixed-document.ts`; `stats().tileParts`). A filtered element is taken in whole, or its blur would be cut at the part's edge. A quarter second after the last change, and once a second in a run that doesn't end, the tile is painted whole, for anything a change reached unseen.
  - Whole repaints had hidden something: `element.animate()` fires no event, and the scan that finds such animations runs four times a second. A logo fading in beside another came along with that one's repaints; repainted in part, it showed up to 60 levels off for a few frames. While something near the screen is followed, new animations are now looked for every 50 ms (0.01 ms a look with 37 animations). With the page held still at 11 moments of a swap, the glass is within 1 level of a full repaint.
- **Content that comes and goes.** Each logo leaves in 0.24 s and the next springs in, with a slide, a fade and a blur, and there's nearly always one at it. Repainted in part they were still the page's most expensive stop, half of it WebKit reading pixels back to blur them. They're layers now (`brief` in `promoted.ts`): painted once without the blur, then moved, faded and blurred by the worker as it draws the glass. Motion moves them by their inline style, one write a frame, which would be a change to the page each time; a layer follows its own element's style instead.
  - A logo sliding in hangs out of its cell, and that sent every change up to the section and repainted whole tiles. Where little is inside, where all of it is now settles that (`SPREAD_MAX`).
  - Held at six moments of such an animation, the glass is within 8 levels of 255 of a page without layers in Chrome, and within 9 in WebKit; after it, the same.
- **Pictures far larger than they're shown.** The first time one was painted into the glass, WebKit decoded all of it on the main thread: 85 ms for a 5000 × 5000 logo shown 93 px tall, 55 ms for a 4500 × 3600 one. A worker decodes a small copy now (`pictures.ts`). Nothing else tried helped: `img.decode()` decodes a copy the canvas doesn't use, and `createImageBitmap(img)` waits for the page's.
- **Room for what's painted after a layer.** The breathing bars were layers in one run and not in the next: 64 things painted after them was the limit, and the hero has about that many. It's 512.
- **Trips to WebKit's GPU process.** Reading pixels back and sending a picture to the worker take about 1 ms each in WebKit, however small. So the stale tiles under the glass share one read of the page, and a blur across two of them is read back once: 110 → 75 ms/s on its own. Canvases kept in memory (`willReadFrequently`) made no difference here.

And one thing the glass got wrong, found on the way: it followed only animations that run on a clock. Tiles are painted ahead, so a section that a scroll-driven animation was still holding transparent stayed that way in the glass. `followScrolled` (`index.ts`) compares those animations' progress as the page scrolls. One changing under the glass repaints there on that frame; any other waits until it's done or has held still for 100 ms. At rest it does nothing.

Left:

- What can't be a layer still repaints, in part: content in a rounded clip, or with something painted over where it goes.
- Numbers that count up under the glass upload whole tiles when the change is as wide as the glass (94 MB/s at 1440 px while they count).

`tests/landing_browser.py` holds these on `playground/landing.html`.

## A heavy marketing site

Two pages of a real product's site, tried on 0.6.1 (2026-12-27): blurred glows, phones drawn as masked SVG, cards that float, a 4K video and canvases behind the content, up to 51 animations running at once. Its header and its translucent cards were made glass in a copy; nothing else was changed.

Frames per second in a WebKit window at 120 Hz (M3 Max, 1440 × 860 @2, production build, one run each; the worst stops and the slowest for the page itself). "Header" is one fixed glass; "all" adds 5 glass cards on the first page and 19 on the second, up to 9 on the screen at once. The number is where the page was scrolled to:

| | No glass | Header: 0.6.1 | now | All: 0.6.1 | now |
| --- | --- | --- | --- | --- | --- |
| First page: 0 (hero) | 120 | 116 | 118 | 17 | 109 |
| 700 (floating cards) | 119 | 96 | 119 | 36 | 110 |
| 1100 | 119 | 38 | 119 | 42 | 119 |
| 3950 | 108 | 81 | 120 | 82 | 120 |
| 7100 | 119 | 86 | 119 | 88 | 117 |
| Scrolling the whole page | 109 | 72 | 112 | 60 | 97 |
| First scroll down after loading | | 47 | 88 | 42 | 74 |
| Second page: 3400 | 119 | 114 | 119 | 68 | 92 |
| 5200, 5700 (over a 4K video) | 119, 119 | 110, 115 | 88, 87 | 119, 119 | 63, 44 |
| 9300 (about 25 pulsing rings with shadows) | 119 | 49 | 84 | 13 | 10 |
| 6300, 7000, 7900 (too much for the page itself) | 9, 8, 9 | 9, 8, 8 | 8, 9, 8 | 7, 7, 6 | 7, 7, 8 |
| Scrolling the whole page | 85 | 31 | 53 | 29 | 46 |

The video is where it got slower: 0.6.1 didn't show it, and its header was a dark slab there. (The rings with all glass settle near 30 after the first seconds, which this run doesn't show.) The first second at such a stop is the slow one (31–40 with the header, then 103–109; all glass 33–39, then 55–69).

At a phone's size (440 × 860), the first page holds 114 to 120 at every stop with all of its glass but one, where three cards float over a phone (21; 0.6.1: 10).

What it was:

- **The same blur, again and again** (`kept.ts`). A filtered element's picture belonged to the display list it came from, and any change to the page makes a new list. It belongs to the element now, until something in it changes. Wide shadows are drawn small and scaled up (`SHADOW_SIGMA`), and wide blurs are halved first (`COARSE_SIGMA`).
- **One region for everything that moved.** Several things moving at once were told to the glass as one box around them all. Each is told on its own now.
- **Waiting for painting to finish** (`document-output.ts`). Safari holds the page at `transferToImageBitmap` until the graphics card has painted the picture: 3 ms for a tile under a wide header, again and again while the page scrolls. A picture whose painting isn't done goes a frame later, when it costs under 1 ms; what the glass can't do without goes at once. `stats().handoverMs` counts it.
- **Every frame presented costs the page** about 1.2 ms in Safari, wherever it's drawn. A refreshed tile waits for the next view, or 9 ms (`REFRESH_MS`).
- **Cards that float** (`float` in `index.ts`). Where only an ancestor's animation moves a card, what moves with it and what stays behind are two pictures. The first goes along, and the second is painted again once it's half a pixel off (`SLID_MOST`).
- **Rings as masks.** A border made with `mask-composite: exclude` over two solid layers is a clip, not a mask, and needs no layer (`solid`, `maskPath`).
- **A page of cards over a video** (`around.ts`). Each frame of the video had everything on top of it painted again. That's two pictures now, one under the video and one over it, and only the frame between them is painted.
- **Video frames** are copied once, no larger than they're shown and only the part under glass, 14 ms before they're painted from (`TAKE_MS`): Safari takes about 15 ms to convert a 4K frame, and whatever asks for it sooner waits. (24 ms was no better, 34 worse.)
- **Costly and never still.** Tiles under the glass take at most about a quarter of the time (`lensWait`), and glass cards over a video likewise, taking turns (`liveTurn`).

Tried for the cards over the video, and no better: an `OffscreenCanvas` in place of each card's own canvas, and two canvases a card in turn.

Left:

- Rings that pulse inside something scaled. A layer isn't allowed under a transformed ancestor, nor with content painted over it, so all of them are painted again with their shadows.
- Many cards over a 4K video hold the page at 55 to 70 frames a second. The time goes to waiting for Safari's graphics process, in whichever canvas call comes first.
- Looking for new animations (`getAnimations`) takes 40 to 50 ms a second on the second page.

`tests/landing_browser.py` (`--only still scroll glow layers`), `tests/moving_browser.py` and `tests/media_browser.py` hold these.

## Checking

After any change to damage, animations, reading, lens scheduling or the controls' CSS, run:

```bash
uv run -q --with playwright==1.58.0 python tests/idle_browser.py --url http://127.0.0.1:4183 --react http://127.0.0.1:4174
```

It checks the rules on a small page. With `--react`, it also stops all the way down the showcase and fails if glass works where nothing moves, if a spinner costs more than about one change a frame, or if fixed glass runs far from the screen. These are counts, not timings, so they mean the same on any machine.

Counts catch wasted work; only a phone shows what it costs. Headless desktop runs looked fine throughout this one. With an iPhone plugged in and Safari's remote automation on:

```bash
python3 tests/iphone_scroll.py --udid <device> --url http://<this Mac's address>:4174/showcase
```

It flings through each section and prints frame rates beside the engine's work (`ms` and `MB` are per second of scrolling). Add `--no-glass` for the page's own ceiling. When reading it:

- **Compare neighboring runs**, let the phone rest between them, and swap the order once. The same build fell from 105 to 52 fps as the phone warmed.
- **Include a section that shouldn't have changed.** If it moved too, the difference is the phone.
- **Compare against no glass**, not against 120.
- **Look at the work, not only the frame rate.** `changes` far above the frame count, or `reads` where nothing moves, is the kind of problem described here.

When a page is slow and the reason isn't clear, open the debug panel (`?glass-debug`): it names what caused each repaint. Then hide one suspect at a time with CSS and fling again; hiding the spinners is what settled this one.

## Known costs

- Glass directly over something moving redraws every frame, as it must. The spinning square in the showcase's "What the glass can see" costs the phone about 80 ms/s of reads.
- A video or canvas under glass is copied for every frame it plays. A canvas that isn't registered is also looked at while it doesn't change, at most every two seconds once it has been still for a while: a small copy, read a frame later.
- A picture of 2 megapixels or more is decoded in a worker, and one that the worker can't have (a content security policy, another site's without CORS) at its full size on the main thread when it first comes under glass: about 3.5 ms a megapixel in Safari on an M3 Max.
- Every section still shows an occasional long frame on the phone, roughly 30–70 ms. Not explained yet.
