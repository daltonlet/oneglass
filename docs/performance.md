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
9. **What moves with the glass isn't a change under it.** A button melting into its menu, or a bar fixed to the screen while a menu scrolls with the page, should cost a repaint only when it passes under the glass (`covered`, `DisplayList.stuck`).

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
- **Glass that blurs everything doesn't need a sharp backdrop.** Panels read the page at 1 pixel per CSS pixel when all of it is blurred by 4 px or more (`backdropDetail`). Buttons and clear glass keep every pixel.

Worst frame over the first, second and third opening in real desktop Safari, with the springs already on the compositor:

|       | Full backdrop   | Coarse backdrop |
| ----- | --------------- | --------------- |
| Alert | 59, 30, 30 ms   | 39, 28, 20 ms   |
| Sheet | 37, 33, 28 ms   | 22, 26, 18 ms   |
| Menu  | 53, 20, 23 ms   | 21, 13, 13 ms   |

An opening sheet had uploaded about 40 MB. An alert's first frame is still long, mostly outside our own calls, and isn't explained.

Thumbs stay on the page thread on purpose. Moved by the compositor, a thumb would run ahead of the glass drawn in it, and the labels it bends would trail. They get cheaper frames, and the touch display boost, now held while any glass exists rather than only fixed glass. With Safari's 60 fps flag on (its default), a thumb under a finger still moves at 60; panels don't.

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
- A video or canvas under glass is copied for every frame it plays.
- Every section still shows an occasional long frame on the phone, roughly 30–70 ms. Not explained yet.
