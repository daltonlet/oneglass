# Fixed navbar over the document

The main fixture is a fixed glass pill inset 12 CSS pixels from the top and sides of the viewport, with `document.body` as its source. Both fixtures attach the lens to the header. **Alignment view** removes displacement, blur, and tint while still drawing the reconstructed pixels. [TypeScript fixture](../playground/navbar.ts) · [React fixture](../src/app/compositor/navbar.tsx) · [Shared content](../playground/publication.mjs)

## Why the earlier renderer lagged, jittered, and flickered

| Symptom | Cause | File |
| --- | --- | --- |
| Periodic hitches while scrolling | Each refill of the padded texture band read the scene and measured every word across a span three bands tall. It painted roughly 2,000 CSS pixels and uploaded up to 16 MB in one `texImage2D`, all on the critical path. | `fixed-document.ts` (before) |
| Glass froze, then jumped | If the lens left the band before its refill arrived, the worker skipped draws and the old frame stayed on screen. | `document-surface.ts` (before) |
| Jitter in the lead | Prediction recomputed its lead from scratch on each sample: `speed × 16 ms`, capped at 1.5 observed steps and gated on two agreeing deltas. Any irregular sampling interval showed up as a lead that jumped by tens of pixels between frames. | `fixed-document.ts` (before) |
| Flicker | The surface toggled `visibility` on resets, page transitions, and jumps. Each toggle exposed the header's own translucent background for a frame. | `fixed-document.ts`, `index.ts` |

Rida's article describes a texture resident under each lens, scroll offsets read in a timed loop, and an `OffscreenCanvas` that a worker presents without waiting for the page's rendering pass. His glass on a document is a small floating button, and the supplied bundle uses the same loop: read `scrollTop`, then draw from a worker (`mount-post-contents`, `scroll-bus`). Neither the article nor the bundle aligns a canvas with compositor-thread scrolling within a frame. A full-width bar makes any residual offset easier to see than a button does. [Rida's article](https://rida.dev/blog/bypassing-ios-safari-60-fps-limit) · [Supplied scroll sampler](../reference/rida/scroll-bus-DMTNaO2T.js) · [Supplied document glass](../reference/rida/mount-post-contents-HHc_Avsq.js)

## Current pipeline

1. **Resident tile ring.** The worker holds the document under the lens's horizontal span as 128 CSS pixel tiles. Tile *k* lives in slot *k* mod *N* of one texture, and the shader samples absolute document coordinates with repeat addressing, so wrapping costs nothing. The default 48 MB budget holds about 2,100 CSS pixels at 2× density for a 1,180 pixel pill. [Surface](../packages/oneglass/src/document-surface.ts)
2. **One tile at a time.** The main thread paints tiles into an `OffscreenCanvas` and transfers each one with `transferToImageBitmap`. It works in 6 ms slices with at most six uploads in flight. Tiles under the lens come first, then tiles ahead of travel (more of them as speed rises), then tiles behind. Scrolling itself sends only a view message. [Controller](../packages/oneglass/src/fixed-document.ts)
3. **Lazy layout.** A content change reads element boxes and styles once. Text is measured the first time a tile that intersects its block is painted, and a node on one line takes one measurement instead of one per word. Bursts of mutations are coalesced, and the stale tiles stay on screen until their replacements arrive. [Scene reader](../packages/oneglass/src/scene-reader.ts)
4. **Prediction (opt-in).** The lead is a least-squares velocity over the last 64 ms, multiplied by `scrollLatency`. It is smoothed between samples, reset on reversal, eased out at rest, clamped to the document bounds, and snapped to output pixels. The default `scrollLatency` is 0, so the glass presents the sampled offset as is. Until a later fix, a reversal check cleared the velocity history whenever the velocity was zero, which kept the lead at zero; the build that looked right on a Mac therefore ran without prediction. `engine.tune({scrollLatency})` changes the lead at run time.
5. **Presentation.** A frame that cannot be drawn keeps the previous frame during continuous motion. After a discontinuity (more than half a viewport in one sample: an anchor jump, `behavior: 'instant'`, a restoration) it is kept for six looks 50 ms apart, and withdrawn only if no frame of the new place has arrived by then. Until 0.4.0 it was withdrawn at once. Safari's smooth scroll crosses a long page in steps of 2,000–11,000 px, each of them a discontinuity, so one press of a tab bar flashed the fallback two to six times. The looks are counted rather than timed because a page that is busy as it lands runs the timer ahead of the tiles and the worker's replies. The host carries `data-glass="pending"` or `data-glass="live"`, so CSS can show a `backdrop-filter` fallback until the first frame. The drawing buffer is preserved, so WebKit never re-presents a cleared placeholder.
6. **Optics.** The rim is a circular bevel that bends rays outward, so content beyond the edge appears compressed into the rim before it reaches the glass. Dispersion splits the channels along the rim normal, and a directional highlight lights the rim. `bevel` sets the rim width. [Shader](../packages/oneglass/src/optics.ts)
7. **Frost.** `blur` is a Gaussian standard deviation in CSS pixels. Following Rida's frost passes (`frostSource`, `frostBlur`, and the kernel builder in his `glass.worker`), each frame resamples the backdrop around the lens into a grid with 2 × 2 supersampling. The grid is coarser for wide blurs, at about 2.5 texels per sigma. Separable horizontal and vertical passes follow. Each pass pairs neighboring taps into one bilinear fetch, up to 32 taps a side. Averaging happens in linear light (gamma 2.2), so bright color blooms instead of turning gray. The lens samples the blurred grid, including the dispersion offsets. [Supplied glass worker](../reference/rida/glass.worker-n1Xv3PKW.js)

## Measurements

Installed Safari 26.6.2 on macOS, with a 1,280 × 880 viewport at 2× density, driven through `safaridriver`. Counts are changes during each trace.

| Trace | Hidden frames | Starved frames | Scene reads | Tiles painted | Paint cost per tile | Worst page frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 144 callbacks of 12 px steps with a reversal (`tests/navbar_scroll.js`) | 0 | — | 0 | 13 | — | 17 ms at p95 |
| Four native smooth scrolls of 1,500 px | 0 | 0 | 0 | 45 | 0.1–0.3 ms | 19–31 ms |
| Four native smooth scrolls of 4,500 px (about 300 px per frame) | 0 | 0 | 0 | 140 | 0.2 ms | 23–26 ms |

Alignment view compares the reconstructed ruled plate to the native page in the same screenshot. The mean channel difference was 0.1 in Safari and 0 in Playwright's WebKit, Chromium, and Firefox. The same holds after a real page reload at the plate in Safari, WebKit, and Chromium.

**Moving registration in Safari.** Measuring on the real display was inconclusive. The probe decoded every frame of a `screencapture -v` recording of the Safari window during programmatic smooth scrolling. In those recordings the glass matched the root scroll-timeline control to within about a pixel (median 0.0 px, 90th percentile about 1 px). Both lagged the native page by about one frame. The same glass/control agreement appeared with a lead of up to 120 px, which a working lead should break, and WebDriver-driven smooth scrolling also left Safari reporting a `scrollY` that differed from what was displayed. These runs are therefore not evidence about trackpad scrolling. Native trackpad input, a camera, or a cooperating test harness is needed.

**WebDriver screenshots are worse still.** The motion probe also reads a still image moved only by the root scroll timeline, which the compositor drives and which is therefore synchronized by construction. In Safari's WebDriver screenshots that control was off by a median 35 px, and the glass by 38.8 px. The screenshot does not capture one coherent compositor frame, so neither number describes what is displayed. This also applies to the 13.8 px figure in the earlier version of this document. In Playwright, which renders screenshots differently, the glass measured a 0.6 px median in WebKit and 9.9 px in headless Chromium. Real calibration needs a camera or a screen recording of the actual display.

## Calibrating on a device

The fixture shows a **Glass** panel. Fling with a trackpad or finger over the ruled plate or the spectrum bars and watch whether the bars under the pill slide against the page around it. The default lead is 0 ms. If the glass trails, raise **Lead ms** a few milliseconds at a time; if it overshoots or swims on reversal, lower it. Pass the value as `createGlassEngine({scrollLatency})`, or add `?latency=` to the fixture URL. Clear **Prediction** to see raw readings. `?tuner=off` hides the panel.

## iOS Safari toolbar

iOS 26 Safari normally draws the page beneath its floating toolbar. In the iPhone 17 Pro Max simulator (iOS 26.5), a `position: fixed` element whose bottom edge comes within about 3 CSS pixels of the layout viewport's bottom changes that. It doesn't matter whether the element is a div or a canvas, or how wide it is. Safari then stops drawing the page under the toolbar, fills that strip with the page background, and resizes the viewport as the toolbar shows and hides.

The tab bar triggered this. Its glass canvas extends beyond the bar so the lens can rise above it, and that reached past the bottom edge. The test probes were: 4 px clear did not trigger, 2 px clear did, and box shadows, `backdrop-filter`, and scroll containers had no effect. The renderer now clamps a fixed lens's canvas overflow on each side to stay at least 8 px inside the viewport. It also re-measures fixed lenses whenever the viewport's size, offset, or scale changes, which keeps a bottom-anchored bar aligned while the toolbar collapses and expands. [Probe page](../playground/viewport-test.html) (`?b=` bottom offset, `?h=` height, `?m=` side margins, `?canvas=` overflow, `?shadow=`, `?blur=`, `?scroller=`). The tab bar demo accepts `?debug` to show the surface edges against the viewport.

### Direction changes

On a phone, steady scrolling in one direction was smooth, but every reversal dropped frames for a moment. That's because every reversal shows or hides the toolbar. Three changes are in place, plus an optional fourth.

- **No canvas resize per frame.** During a toolbar transition the bottom bar slides 10–14 px toward the screen edge over several frames, often with `innerHeight` unchanged. The 8 px edge clamp shrank the canvas inset on each of those frames (16 → 5 → 3 → 2 in the simulator), and every change reallocated the worker's WebGL canvas and layer framebuffers. An inset now shrinks once, 12 px past what is needed, and grows back only when a layered lens starts to lift above the bar, that is, when the overflow is about to be used. An earlier version regrew after the page had been still for 300 ms. That cost two reallocations per toolbar transition: an iPhone session logged 58 surface resizes. In the simulator, three swipes with toolbar transitions and then a tab press now cause one shrink and one regrow.
- **Scroll keepalive** (`scrollKeepalive`, default on). Rida reports that WebKit sends scroll offsets to the main thread only about ten times a second while the toolbars resize. A 1 px fixed element runs a scroll-driven animation (`animation-timeline: scroll(root)`) on `background-color`, between two fully transparent colors. Because the compositor can't animate that property, WebKit has to service the timeline on the main thread every frame. The simulator shows no difference, but on an iPhone 17 Pro Max during toolbar transitions:

  | | Keepalive on | Keepalive off |
  | --- | --- | --- |
  | Frames that reused a stale `scrollY` | 23% (404/1775) | 72% (2369/3293) |
  | Dropped page frames | 3.3% (59/1800) | 6.3% (238/3775) |

  Steady scrolling dropped about 1% either way. The keepalive costs one invisible element and is skipped where scroll timelines are unsupported.
- **Steadier prefetch.** The side that prefetch favors switches only after a full tile (128 px) of travel in the new direction. The ahead share drops from 65% to 55% of the spare ring, so a reversal finds more tiles already resident. While the page scrolls, prefetch tiles get at most 2 ms per slice and wait 8 ms between slices. Tiles under the lens keep the full 6 ms slice.
- **Lower resolution during transitions** (`transitionScale`, off by default). While the viewport resizes or a fixed lens slides on screen, the lens's canvas can draw at a lower scale, for example 2 canvas pixels per CSS pixel instead of 3. That's 44% of the pixels on a 3× phone. Each change reallocates the canvas, so the scale drops once when a transition starts and returns once the viewport has been still for 400 ms and the page for 150 ms. Tile resolution is separate and unaffected. It ships off: on an iPhone 17 Pro Max the runs with and without it differed by about as much as steady scrolling differed between runs.

  | Dropped page frames | 2× on | Off |
  | --- | --- | --- |
  | Toolbar transitions | 3.5% | 13.9% |
  | Steady scrolling | 2.2% | 6.8% |

  The run before the option existed already showed 3.3% toolbar drops.

The tab bar demo's `?debug` overlay measures these on a device:
- the canvas resize count and the last few insets;
- frames where `scrollY` repeated in the middle of a scroll ("stale scrollY");
- dropped page frames.

Each figure is split into toolbar transitions, detected from the bar's own movement, and steady scrolling. `?keepalive=off` turns the keepalive off for an A/B comparison. `?transitionscale=2` turns on the lower transition scale, and the overlay then counts how often a lens dropped its scale. The simulator's absolute frame drops mean nothing: it drops about half its frames with no toolbar movement at all.

## Glass slower than the page on iOS

On an iPhone 17 Pro Max the page scrolled at 120 Hz, but the glass visibly moved at a lower rate. Content sliding under a bar looked smoother outside the glass than inside it.

**Why.** The page's own scrolling runs on the compositor. The glass can move only when the main thread reads a new scroll offset. Rida measured about 80–90 distinct offsets a second on iOS, even with a phase-locked reader like ours. The device overlay agreed: 28–32% of 120 Hz frames during steady scrolling reused the previous `scrollY`, which is about 85 glass positions a second.

**Rida's fix.** ProMotion keeps a Safari page at about 90 Hz or less unless a compositor animation runs. His pages call it a display boost, and it works like this:
- On every `touchstart` (iOS only, detected by `GestureEvent`), attach a GPU-animated mark and start an animation-frame loop.
- The loop drives a "pacer": a tiny hidden scroller that `scrollTo({behavior: 'smooth'})`s 200 px back and forth every 250 ms.
- Both are released one second after the last finger lifts. This comes from `boot-post-contents` in `reference/rida`; the article credits that step with taking scroll reads from about 90 to 120 a second.

Our refresh boost only ran while a control animated, never while the page scrolled.

**Now.**
- `touchDisplayBoost` in [motion.ts](../packages/oneglass/src/motion.ts) does the same. It also holds on while the page is still scrolling, since momentum can outlast one second.
- The engine holds it while a fixed lens exists (`displayBoost`, default true).
- The pacer is marked `data-glass-exclude`, so its scrolls don't trigger scene reads.
- The tab bar demo accepts `?boost=off` for comparison.
- On an iPhone 17 Pro Max it made no visible or measured difference yet. Desktop Safari's glass measured about 105 fps (amber on the meter); Chromium was near perfect.

### Stale scroll reads

Rida's workarounds for stale scroll reads, from the article and `reference/rida`:

| Workaround | Purpose | Status here |
| --- | --- | --- |
| Phase-locked reads (`MessageChannel` + `setTimeout`, two per frame) with an empty animation-frame loop, which makes Safari flush the position each frame | Fresher reads | Have it |
| Display boost | Raises reads from about 90 to 120 a second | Added; no improvement seen on an iPhone 17 Pro Max |
| Scroll-timeline keepalive | Against the 10 Hz throttle during toolbar moves | Have it |
| Device-pixel viewport | Precision: rounding no longer hides slow movement | Not done |
| Scroll tripwire | Earliest wake-up, see below | Not done |

How the device-pixel viewport works:
- `scrollY` comes in whole CSS pixels, so on a 3× screen a scroll slower than one CSS pixel per frame repeats values while the page moves.
- On iOS touch devices his site swaps the viewport meta tag and a `--unit` layout property so that one CSS pixel is one device pixel.
- The site then sizes everything through `var(--px)`.

The tripwire is a 4-device-pixel sentinel at the top of the viewport. Its `IntersectionObserver` fires as soon as scrolling starts, before a scroll event arrives.

The meter's Details line splits stale reads by cause:
- **sub-pixel:** the page moved less than 1.5 px a frame, so rounding explains the repeat;
- **throttled:** faster than that, so the read itself was held back.

It also reports whether `scrollY` was ever fractional. In the iOS 26.5 simulator, `scrollY` was whole pixels only, and all 25 stale reads in a swipe sequence were throttled. That points at the display boost, not the device-pixel viewport. A device run decides it.

Device runs:

| | iPhone 17 Pro Max | Desktop Safari |
| --- | --- | --- |
| Glass on time | 66–68% | 88% |
| Scroll reads on time | 67% | 88% |
| Page frames on time | 91% | 100% |
| Stale reads, sub-pixel | 221 | 503 |
| Stale reads, throttled | 207 | 49 |

The glass matched the scroll reads exactly on both, so every miss was a read that didn't change. Chromium, which reports fractional `scrollY`, was near perfect.

**Sub-pixel recovery** (`subpixelScroll`, default on; `?subpixel=off` in the demo):
- Each change of a whole-pixel `scrollY` marks the true position crossing a pixel boundary.
- During slow scrolling (under 1.5 px a frame, one direction), the engine fits a line through the last 200 ms of changes, set half a pixel back along the motion.
- It presents the backdrop at that position, clamped to ±0.5 px of the current read, so it can't contradict Safari or overshoot a stop.
- It eases out when motion stops, so resting alignment is exact; the navbar suite's resting comparisons still match.

Scripted slow scrolls on the tab bar, at 2×:

| Scroll | WebKit off | WebKit on | Chromium off | Chromium on |
| --- | --- | --- | --- | --- |
| 1 px every 2 frames | 51% | 88% | 51% | 94% |
| 1 px every 3 frames | 35% | 65% | 34% | 66% |

At 1 px every 3 frames, 65–66% is the ceiling: the canvas's 0.5 px grid allows a move on only two frames in three. A 3× phone has a finer grid.

This addresses the rounding share. The throttled share on iOS still needs the display boost to work. The meter's Details now report the share of scrolling frames in which the boost was active, to check whether it engages on a device.

**Display boost audit.** On an iPhone 17 Pro Max the meter showed the boost active on 100% of scrolling frames, and the display already at 116–121 Hz. Scroll reads were still 67% on time:

| Stale reads | Count |
| --- | --- |
| Sub-pixel (rounding) | 186 |
| Throttled | 557 |

Rida's boost raises ProMotion from about 90 Hz to 120 Hz when nothing else scrolls, as in his controller demos. A page scroll already holds the display at 120 Hz, so the boost has nothing to add there. It stays on, since it costs little and helps when a glass control animates with no page scroll, but it isn't the fix for page scrolling.

**Reading twice per frame.** Rida's reader runs at `samplesPerFrame: 2` with `leadMs: 1`: two reads per display frame, each a millisecond before its half-frame slot, at least half a slot apart because iOS rounds `performance.now()` to the millisecond. Ours read twice per frame only at 60 Hz, and once per frame at 120 Hz, so a position Safari delivered just after the read waited a whole frame. The sampler now uses his schedule at every rate. Not yet measured on a device.

**Sub-pixel recovery switches itself off** for a lens after its first fractional `scrollY` read. Chromium reports sub-pixel positions itself, and there the estimate could only add error.

**Document or element scrolling** (the [scroll probe](../playground/scroll-probe.html), the same reader with no glass; `?mode=element` scrolls a full-screen element). On an iPhone 17 Pro Max:

| | Fresh reads | Distinct positions/s | Stale reads: rounding | Stale reads: throttled |
| --- | --- | --- | --- | --- |
| Document | 66% | 77 | 220 | 1277 |
| Element | 83% | 103 | 252 | 962 |

Rida's 120 Hz figures were measured on scrolling elements, his controllers. A page that scrolls inside a full-screen element would get about a third more positions, but Safari's toolbar would no longer collapse; deferred for a later pass. The demo itself reached 80% fresh reads once Safari's page zoom was back at 100%. At 80% zoom it laid out 518 px on a 414 pt screen and read only 72–74%.

**Finger down or momentum.** The probe and the meter split stale reads by whether a finger is down. They also report how often a passive `touchmove` brings a new finger position during native scrolling: while a finger is down iOS moves the page with it, so touch input could stand in for stale reads during drags. In the simulator, reads were fresh on 100% of drag frames (109 touchmoves a second) and on 61% of momentum frames. That points at momentum, where no touch input exists. Needs a device run.

**Prediction (Lead ms) on iOS** raised the glass to 92–94% against 81–84% reads. It looked about the same as prediction off, with more jank, so it stays off.

On an iPhone 17 Pro Max:

| | Demo | Probe |
| --- | --- | --- |
| `touchmove` rate | 117/s | 121/s |
| Drag frames with a new finger position | 73% | 94% |
| Drag frames with a fresh scroll read | 53% | 81% |
| Momentum frames with a fresh scroll read | 69–75% | 69–75% |

Most scrolling time is momentum. That led to two estimates in [scroll-assist.ts](../packages/oneglass/src/scroll-assist.ts):

- **Touch** (`touchAssist`, default on; `?touch=off`). iOS moves the page one-to-one with a single finger, so between reads the offset is a constant minus the finger's y.
  - **Calibration:** the constant follows real reads at 25% a read, which keeps the estimate on the reads' timeline while it moves every frame.
  - **When it engages:** only after two reads confirm the page follows the finger, which excludes touch slop and horizontal controls such as the tab bar. Never at the top or bottom edge, where the page rubber-bands.
- **Momentum** (`momentumAssist`, default on; `?momentum=off`). After a confirmed touch release, once a frame passes without a fresh read, the backdrop moves on one frame's travel at the speed of the latest reads. It holds there until the next read, so errors can't accumulate. It stops on a new touch, at the edges, or once reads stop. A first version followed UIScrollView's deceleration curve (speed × 0.998 per ms) from the finger's speed at release; see the device results below.

Rules for both:
- The glass shows whichever is further along the motion, the estimate or the real read, so it never falls behind a read.
- Estimates more than 48 px from the read are dropped.
- When an estimate ends it eases out.
- The meter's Details report each estimate's samples and its smoothed distance from the next fresh read, in pixels, to judge accuracy on a device.

The first version followed only the estimate during a drag. With touch events rarer than reads (CDP-driven Chromium, about 40 a second), the glass then moved less often: 50% against 57% off. A fresh read with no new touch event left the glass in place. Taking the further-along of the two fixed it: 53% against 54%. In the same test the momentum estimate raised the glass from 54% to 61%, about 4.6 px from Chromium's reads; Chromium's fling curve isn't iOS's. The simulator was too loaded to judge either (page frames 63–68% with both estimates off), so both await a device run.

Device runs on an iPhone 17 Pro Max, one Copy report each:

| | Glass on time | Scroll reads | Estimate error |
| --- | --- | --- | --- |
| Touch off | 82% | 79% | – |
| Touch on | 85% | 74% | 0.3 px |
| Touch + momentum (curve version) | 85% | 70% | touch 6.2 px, momentum 16.5 px |

The touch estimate is effectively exact and lifts the glass well above the reads, so it stays on by default. The curve-based momentum estimate drifted visibly, so it was replaced by the one-frame, read-speed version. In synthetic Chromium flings that version's error is 0.5 px, against 4.6 px for the curve. It only helps if Safari skips positions rather than delivering them late; Rida describes the skipping. On the device it measured 0.3 px from the reads, with the touch estimate at 0.7 px. The glass was 84–85% on time against 72% reads, about 2 points better than touch alone. Momentum is on by default.

**Chromium audit.** Chromium was near perfect at `8b0e7c6` and looked worse after sub-pixel recovery went in. The A/B below served `8b0e7c6` and `e1d5c1b` side by side and drove both with the DevTools protocol's native smooth-scroll gesture (`Input.synthesizeScrollGesture`), 3 runs per row:

| Chromium | Speed | `8b0e7c6` glass | `e1d5c1b` glass | Max estimate offset |
| --- | --- | --- | --- | --- |
| Headless | 600 px/s | 82.5% | 86.6% | 0 px |
| Headless | 1800 px/s | 86.1% | 86.4% | 0 px |
| Headed (window throttled, ~80% page drops) | 600 px/s | 64.9% | 76.6% | 0 px |
| Headed (window throttled, ~80% page drops) | 1800 px/s | 48.5% | 50.0% | 0 px |

The current code is never worse. The estimates add nothing in Chromium (max offset 0 px), and headed Chromium reported fractional `scrollY`. Of the changes since `8b0e7c6`:
- Two reads per frame: reaches desktop Chromium; more reads, never fewer.
- Touch and momentum assist: need a touch, so never engage there.
- Display boost: needs `GestureEvent`, which only iOS Safari has.
- Inset policy: only acts near the viewport's edge.

The regression came from sub-pixel recovery running on Chromium's exact fractional positions before `05c16ba` added the fractional-read guard.

**Deceleration in Chrome was a meter artifact.** On a Mac trackpad, Chrome read 115–120 fps until a fling was left to coast, when it dropped to 70–90. A simulated coast in the user's Chrome (speed shrinking 5% per frame) reproduced it, scoring 82% / 97 fps. The positions explain why: `998.5, 998.5, 998.5, 998.5, 998.5, 999, 999, …`. Chrome moves the page in device-pixel steps (0.5 px at 2×), so in the slow tail it holds still for several frames. The meter counted those frames as skips, for both scroll reads and glass.

Both meters now count a frame as skipped only if the page had at least a device pixel (for the glass, an output pixel) to move in it. The same coast now reads 100% / 120 fps. Real misses still register:
- WebKit's whole-pixel reads still show 51% with sub-pixel recovery off, and 99% with it on.
- Induced 30 ms main-thread stalls still show 12–46 skipped refreshes, depending on the engine.

**Tried and removed: extrapolating through stale frames.** Once a frame passed without a fresh read, the experiment moved the backdrop one frame's travel on at the measured velocity.

| Engine | Scroll | Glass moved, fill off | Glass moved, fill on |
| --- | --- | --- | --- |
| Chromium | Every other frame | 51% | 93% |
| Chromium | Steady | 99% | 79% |
| WebKit | Every other frame | 52% | 61% |

In the steady case the glass sometimes moved a frame early and then waited: uneven cadence. Deciding that a read is stale needs to know when the browser will deliver the next position, which the page can't see. Rida doesn't extrapolate either.

## Rubber-band overscroll

What each browser shows the page during a bounce, from the [bounce probe](../playground/bounce-probe.html):

| Browser | Top edge | Bottom edge |
| --- | --- | --- |
| iOS 26.5 Safari (simulator) | Invisible: `scrollY`, the visual viewport and element positions all stay put | `scrollY` runs past the end (886 → 1019 → 886); `visualViewport.offsetTop` equals the overshoot |
| macOS Safari 26.6 | `scrollY` goes negative (to −189) | `scrollY` runs past the end (661 against a maximum of 583) |
| Chrome 157 on macOS | Invisible: `scrollY` stays at 0 while the content stretches | Invisible: `scrollY` stays at the maximum |

**The bug.** The engine kept its scroll lead inside the document by clamping it to `[−scrollY, maxScroll − scrollY]`. With `scrollY` outside that range, the clamp produced exactly the lead that canceled the overscroll:
- At −189 the lead became +189, so the glass held still while the page bounced.
- 100 px past the end the lead became −100, so the glass moved against the page: the tab bar's bounce "in the opposite direction" on iOS.
- As the bounce settled, the lead eased back, which showed as a flicker at the end.

The clamp now applies only towards the document's range, and never undoes an overscroll the browser reports. Checked in Chromium by overriding `scrollY` to −189 and to 100 px past the end: the lead was +189 and −100 before the fix, and 0 after. The scene now paints the page's background 512 px past both ends (it was 256 px), so a deep bounce shows the background rather than an empty texture.

**Chrome's rubber band, rerun from wheel events** ([scroll-elastic.ts](../packages/oneglass/src/scroll-elastic.ts)). Chrome stretches the content in the compositor; fixed elements stay put and the page sees nothing. The page does still get the trackpad's wheel events, so the engine reruns Blink's model, from `third_party/blink/renderer/platform/widget/input/elastic_overscroll_controller{,_exponential}.cc`, which every platform but Windows uses:
- **Stretch:** scroll delta the page can't use at an edge accumulates as a force once it reaches 10 px; stretch = force ÷ 20.
- **Return:** when the gesture ends, or a momentum scroll reaches the edge while stretched, the stretch animates as (s₀ + v·t·0.31)·e^(−20t/1.6), with v the latest scroll velocity in px/s and t in seconds, until it is under 1 px.

Wheel events don't carry the gesture phase, so momentum is inferred from four same-direction deltas that never grow, and a 60 ms pause ends a gesture. The stretch is added to the presented offset after the lead clamp. It runs only in Chromium on macOS, and not when the root or body sets `overscroll-behavior-y: none`.

Synthetic wheel streams in Chromium:
- A pull of about 260 px past the top stretches to −13 px, carries briefly to −18 px at the release speed, then decays to 0.
- A fling into the top peaks at about −51 px, then decays.

On a real trackpad the first bounce matched Chrome's, but the glass then bounced twice more, smaller, about a second later. The cause was the fling's momentum tail: it kept sending shrinking deltas past the edge after the bounce ended, and the model counted them as a new stretch. Blink ignores scroll updates once it animates, and stays inactive until a new gesture begins. The model now does the same, ignoring the rest of a gesture after its bounce until a pause marks a new one. A synthetic fling with a 2.3 s tail went from three bounces (peaks −87, −9 and −2 px) to one.

At first a new gesture was recognized only by a 120 ms pause in wheel events. A Mac fling's momentum can still be trickling in when the next scroll starts, so later overscrolls were ignored until a click stopped the momentum. A new gesture is now also recognized when:
- the delta reverses direction;
- the delta grows by more than half;
- the page scrolls away from the edge.

None of those can happen in a momentum tail. Continuous synthetic streams now bounce each time: a fling straight into a fling, and a fling, a scroll down and up, then a pull.

The first version of those rules caused occasional late bounces. Real tails jitter (1, 2, 1, 3 px) and include zero deltas, and either could pass for a new gesture. The rules now:
- skip zero deltas;
- need 2 px against the bounce to count as a reversal;
- need a delta of more than twice the largest of the last three, plus 4 px, to count as growth.

On a seeded jittery tail with zeros, the previous rules left the glass about 3 px out of place for most of a second after the bounce; now it stays at rest. Back-to-back gestures still bounce each time.

**Still open: iOS's top bounce.** The page sees nothing there. Rida models it from the gesture with UIScrollView's rubber band, fitted to WebKit to about 0.26 px:
- stretch `(1 − 1/(x·0.55/h + 1))·h` for finger travel x past the edge and viewport height h;
- a critically damped spring back with a 0.4 s response.

Not built yet.

## Measuring glass frames

The tuner's fps used to divide `presented` by time. That number counted draws, not frames:
- **It summed every fixed lens.**
- **It counted extra redraws,** from tile arrivals and lens movement.
- **It counted several draws in one refresh,** although only the last can reach the screen.

It read 300+ on an iPhone while the glass ran visibly below 120.

`engine.measureFrames(true)` now counts per lens. The [frame meter](../packages/oneglass/src/frame-meter.ts) sorts the glass's movements into display refreshes. It uses the page's display clock: the scroll sampler's phase and interval from `requestAnimationFrame`, sent with each view on the shared `timeOrigin` timeline.
- **Moved frames** are refreshes in which a draw showed the page at a new offset. Redraws at the same offset don't count. An earlier version counted any draw, which hid stale scroll reads.
- **Skipped** counts refreshes without a move between two that had one, less than 100 ms apart. Each one showed the glass in place while the page moved on.
- **Tuner fps** is the display rate × the share of refreshes in the last scroll where the glass moved, over the whole gesture.

The [meter panel](../playground/meter.ts) sits at the top of the tuner, and in the tab bar demo's `?debug` overlay.
- **Verdict first.** "Glass keeps up with the page", "skips some frames", or "falls behind", from the worst lens over the last scroll, with a colored dot.
- **A one-line cause,** naming the weakest input:
  - stale scroll reads, and whether they're worst during toolbar moves;
  - dropped page frames;
  - late glass frames when both inputs were on time.
- **A table of on-time shares.** Higher is better throughout: green from 95%, amber from 85%, red below. It covers each lens's glass, scroll reads and page frames, with toolbar transitions split out once they occur. Columns are the last scroll (the gesture plus its momentum) and since Reset.
- **Below the table:** the environment (backend, display Hz, output scale, boost and keepalive state), with draw cost, tiles and layout folded under Details.
- **Tapping the verdict** folds the panel to one line.

Animation frame callbacks inside the worker would be a more direct clock. But iOS Safari fires them only sporadically: 2 for 35 draws in the simulator.

Checks, using scripted scrolls on the tab bar:

| Scroll | Chromium (120 Hz) | WebKit (60 Hz) |
| --- | --- | --- |
| Every frame | 3% skipped | 0% skipped |
| 30 ms main-thread stall every tenth frame | 27% skipped | 13% skipped |
| Moving on every other frame, like stale reads | 49% skipped | 48% skipped |

Limits:
- The meter can't see whether the compositor displayed a frame.
- "On time" is measured against the page's animation frames. iOS Safari holds those at 60 by default ("Prefer Page Rendering Updates near 60fps"), while the glass can present between them, so for such pages the meter adds two rates per lens on a 120 Hz clock: **positions drawn** and **scroll positions read** (`positions`, `reads` and their gaps in `stats().lenses`). When the two agree, the scroll input is the limit, not the drawing. On a 60 Hz screen only every other position can show.

Checks of those rates (`tests/meter_browser.py`), with page frames thinned to 60 a second by a script and scroll positions supplied by the clock:

| Positions given | Chrome | Safari on a Mac | iPhone 17 Pro Max |
| --- | --- | --- | --- |
| 60 a second | 60 | 59–60 | 60 |
| 90 a second | 88 | 87 | not run |
| 120 a second | 117 | 113–114 | 104–108 |

Real touch scrolls on the iPhone in the same setup drew 95–102 positions a second from 95–98 read, where the page-frame figure could only say 57 fps. The script thins the page's callbacks, not WebKit's own rendering.

With Safari's 60 fps flag really on (iPhone 17 Pro Max, Safari 27.3, touch scrolls sent by WebDriver, 2026-12-23), page frames ran at 59–61 Hz:

| Scrolling | Positions drawn a second | Positions read a second | Page-frame figure |
| --- | --- | --- | --- |
| Page, two loads | 97–101, then 88 | 99–100, then 88 | 55–59 fps |
| Element (`&scroller`), two rounds | 90, 98–99 | 96–98 | 53–54 fps |
| Page, `&boost=off` | 99–100 | 97 | 54 fps |

So the glass draws well past the page's 60, about as often as Safari hands it a new position. The display boost doesn't change how often it draws, but it does change the screen (next table). Given 120 positions a second with the page still, one run read 81–84 of them and another 111–112.

**What the screen did.** Instruments' Display instrument recorded the same phone's screen updates (`display-surface-swap`) with the flag on. The page stood still and only the glass was given moving positions:

| Running | Positions drawn a second | Screen updates a second |
| --- | --- | --- |
| Glass at 60 | 59 | 56 |
| Glass at 120 | 112 | 60 |
| Refresh-boost mark alone | 0 | 0 |
| Mark + glass at 120 | 91 | 59 |
| Mark + hidden scroller alone | 0 | 111 |
| Mark + hidden scroller + glass at 60 | 59 | 116 |
| Mark + hidden scroller + glass at 120 | 111 | 116 |

- Drawing at 120 doesn't raise the screen's rate by itself, and neither does the refresh-boost mark. The hidden scroller of `touchDisplayBoost` does, as Rida's post says: the display goes to 120 only while something scrolls.
- The scroller causes screen updates of its own, so this doesn't show that each one carried a new glass position. The glass drew about as many as the screen showed, which makes it likely; a slow-motion video would settle it.
- `touchDisplayBoost` runs from a touch until about a second after it. Glass that moves with no touch and no scrolling shows at 60 with the flag on.

## Element scrollers

A fixed lens can follow an element scroller as well as the page: create the scene with the scroller as its root. Every scroll read goes through a `ScrollSource` (`scroll-source.ts`), which gives the offset, the largest offset, the content height, where content coordinates start on screen, and the visible port. The page's source reads `scrollY` and the visual viewport; an element's reads `scrollTop` and its client box. Everything downstream (the phase-locked sampler, sub-pixel recovery, touch and momentum assist, the lead clamp, and Chrome's rubber-band model, which listens only to wheel events over the scroller and honors its own `overscroll-behavior`) is shared.

Why bother: on an iPhone 17 Pro Max the scroll probe measured fresh reads on 66% of frames for the document and 83% for an overflow element (77 against 103 distinct positions a second). An app shell that scrolls inside a full-screen element gives the glass about a third more positions to draw.

What changed to support it:
- A lens takes the fixed path when its host is `position: fixed`, or when `attachLens(host, material, { fixed: true })` says it stays put while the root scrolls (a tab bar positioned in a fixed frame beside its scroller).
- The scene reader no longer skips the root when the root is itself fixed (a full-screen scroller usually is), doesn't paint the scroller's own box into tiles (it sits at the current offset), and fills the ground with the nearest opaque background behind a transparent scroller.
- The scroll keepalive puts a keeper inside the scroller on a named scroll timeline (`--lg-keepalive-N`, set inline on the scroller and restored on release), reference-counted per scroller.
- The page or an outer scroller moving the element scroller re-measures the lens.

The tab bar demo's `?scroller` flag runs the same page inside a `position: fixed; inset: 0` scroller. In WebKit and Chromium the glass matches the page mode pixel for pixel at several offsets.

**Trade-offs on iOS Safari.** It doesn't draw a full-screen fixed element beneath its floating toolbar (a large-viewport height didn't change that), so the content stops at the toolbar's top. It also doesn't minimize the toolbars when an element scrolls. Page scrolling stays the default; an element scroller is for app shells that already accept those.

## Remaining limits

- **The offset is predicted, not eliminated.** The page moves on the compositor thread and the glass is drawn from a sampled offset. The right lead depends on the display (60 Hz or ProMotion), Low Power Mode, and the browser. A hybrid would remove the offset from most of the bar: native `backdrop-filter` for the flat center, which the compositor keeps in step, with WebGL only for the bevel. It would trade some optical consistency for that.
- **Fidelity of the reconstruction.** The scene reader handles text, solid and gradient backgrounds (linear, radial, and repeating, with corner keywords and angles), ruled patterns, per-corner elliptical radii (including percentages, so `border-radius: 50%` is a circle), rounded borders, opacity, images, and registered canvas and video sources. It omits pseudo-elements, box shadows, transforms, filters, `conic-gradient`, background images from URLs, SVG images (they can taint the canvas in WebKit), and text decorations other than underline and line-through. A fixed element other than the lens is left out of the document texture. A sticky element is painted at its in-flow position.
- **Contrast.** The tint is constant. Over dark content, dark navigation text loses contrast. An adaptive tint would sample the luminance under the lens.
- **Accessibility preferences.** The engine does not yet read `prefers-reduced-transparency`. Pages should keep their CSS fallback for it.
- **Memory.** The default texture budget is 48 MB. Lower `textureBudget` on memory-constrained devices; the controller reduces texture scale before it reduces coverage below the lens plus four tiles.
- **Untested here.** Physical iPhone momentum, address-bar resizing, operating-system tab eviction, and the displayed frame rate on ProMotion displays.
