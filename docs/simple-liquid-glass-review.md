# Review: simple-liquid-glass

What OneGlass can take from [lucaperullo/simple-liquid-glass](https://github.com/lucaperullo/simple-liquid-glass), read at `ea84dc9` (6.0.0, 2026-11-12). MIT licensed, so code can be adapted with attribution; ideas are what matter here. Its looks and animations are not a reference.

## What it is

About 14,000 lines of source, with three generations of renderer side by side:

- **5.x `<LiquidGlass>`.** Captures the page with vendored html-to-image (SVG `foreignObject` serialisation, then rasterised), or on desktop Chromium uses an SVG `backdrop-filter` with displacement maps, which samples the live page with no capture at all. `renderer="auto"` picks a strategy per panel and reports why (`getDiagnostics()`).
- **6.0 `/next`.** The page describes glass as data (layers of rounded shapes, materials as GLSL). A renderer in a worker draws it and runs the shapes' springs on its own clock. **It doesn't read the DOM:** the backdrop is a bitmap or video you supply (`layer.setBackdrop`, `streamBackdrop`).
- **An engine API** for custom materials, layers with glass over glass (`slg_under`) and pluggable backdrop sources.

Its README publishes a benchmark against nine other libraries: 48 panels scrolling over a photograph in Chrome, Firefox and Safari, plus an Android phone, with frame rate, CPU and gzip size.

## How it differs from OneGlass

| | simple-liquid-glass | OneGlass |
| --- | --- | --- |
| Backdrop | Supplied bitmap or video (6.0); `foreignObject` snapshots or live SVG filter (5.x) | The DOM, read into a display list and painted into tiles |
| Fixed glass and scrolling | Samples `scrollY` once per page frame and extrapolates linearly for 34 ms (`next/scroll.ts`) | Samples twice per display frame, recovers sub-pixel offsets, assists touch and momentum, follows rubber-banding, keeps iOS awake. Well ahead. |
| Many flowing panels | One shared canvas per "crowd" of siblings, one compositor layer | One canvas per lens |
| Presentation | `bitmaprenderer` canvas, `transferFromImageBitmap` | 2D canvas, `drawImage` of the worker's `ImageBitmap` |
| Shape animation | Springs run in the renderer; DOM content follows through compositor animations | Springs on the page thread (`scrollSampler`, `animator`) |
| Measurement | Public benchmark harness, `getGlassEngineStats()` (uploads, bytes, frame ms, strategy per element) | `stats()`, the frame meter, the Playwright suites; no multi-lens benchmark |

The core bets differ. Theirs is speed on a supplied backdrop. Ours is fidelity to the live DOM and to native scrolling. Most of their 6.0 speed comes from not reading the DOM, which we can't give up. What transfers is everything around the read.

## Worth adopting

In rough order of value for the effort.

### 1. A multi-lens benchmark, before any optimisation

**What they do.** One fixture (48 panels, 200 × 120, scrolling over a photograph) and the same numbers for every change: frame rate per browser, main-thread CPU, phone frame rate, and how many surfaces really refract.

**For us.** A `playground/bench.html?n=48&preset=…` fixture of flowing lenses over rich content, scrolled by script, with a Copy report like the tab bar's meter. Report the display rate held, main-thread ms per second, `stats()` deltas (scene reads, rasters, presented) and long tasks. Every item below should be measured on it before and after. This follows the project's rule of measurement over claims.

### 2. Zero-copy presentation for flowing lenses

**What they do.** The worker's `ImageBitmap` goes to a `bitmaprenderer` canvas with `transferFromImageBitmap`, with no 2D copy (`core/webgl/runtime.ts`, 5.5's "CPU presentation optimization").

**For us.** `index.ts` draws each frame into the lens's 2D canvas with `drawImage` and then closes the bitmap. When the backend is the worker, use a `bitmaprenderer` context and transfer instead. A canvas can't switch context types, so choose at attach from `backend.mode`, keeping 2D for the main-thread path. Small change, and it removes a full-size copy per lens per frame.

### 3. One layout read per frame across lenses

**What they do.** `frameRect` and `frameScroll` (`core/webgl/contextPool.ts`) memoise `getBoundingClientRect` and the scroll position for one synchronous frame, and the ticker runs every panel's reads before any panel's writes.

**For us.** The engine's `wake` loop awaits each flowing lens's `draw()` in turn. Each one reads `geometry(root)` and its canvas rect, then writes canvas size and visibility, so the next lens's read can force a fresh layout. Split `draw` into a measure phase, run for every lens first, and a render-and-present phase. Memoise `geometry(root)` per frame. This matters most on pages with many flowing lenses, like the showcase's preset grid.

### 4. Share the display list between flowing lenses

**What they do.** Siblings over one backdrop share a capture and texture: "sample in place" through a region uniform instead of copying a crop per panel.

**For us.** Fixed lenses already share one display list per content version (`documentList` in `index.ts`). Flowing lenses each call `readScene` for their own area and raster their own sheet, so twelve tiles over one backdrop mean twelve reads and twelve uploads after any DOM change. Give flowing lenses the same per-version shared list. A shared tile cache, so neighbouring lenses reuse raster work, is the larger step after that.

### 5. Compositor-driven content for animated glass

**What they do.** `next/content.ts` (`ContentFollower`) runs the renderer's springs ahead of time on the page thread and hands the path to the compositor as a Web Animations keyframe animation, starting when the glass's animation does. DOM content and worker-drawn glass then move together at the display's rate, even when the page thread is slower. Paths are thinned to keyframes more than 0.1 px off a straight line, and not replanned for moves under 0.3 px.

**For us.** This is the missing half of the draggable-lens plan in CLAUDE.md. The glass can resample resident tiles at a new position (as fixed lenses do), but the element itself must also move off the main thread, or it trails the glass. It applies to the tab bar's lens and the switch thumb too. For pointer-driven drags the path isn't known ahead of time, so measure whether per-event replanning beats a plain transform first.

### 6. Diagnostics that say what each lens is doing

**What they do.** `getGlassEngineStats()` reports per-frame uploads and upload bytes, main-thread frame time, and a per-element list of strategy and reason (`webgl-scene`, `svg`, `css-fallback`, and so on).

**For us.** Add `uploads`, `uploadBytes` and `frameMs` to `stats()`, and a per-lens list of kind (fixed or flowing), `data-glass` state and backend. They're cheap counters, they make the benchmark and device reports more honest, and the per-lens list answers "why is this lens flowing?" questions.

## Worth considering later

- **Dirty-region recapture.** 5.x patches only the changed sections of a snapshot (`core/webgl/partialCapture.ts`), behind strict guards: opaque, clipped, non-overlapping sections, no `:has()` or sibling selectors anywhere in the stylesheets, no pseudo-elements or fixed descendants. Any mutation in OneGlass bumps the scene version and every lens re-reads. A narrow version could pay off for live text (clocks, counters) that today needs `data-glass-exclude`: a `characterData` change inside an element whose box doesn't move. Their guard list shows how easily it goes wrong.
- **A Chromium-only live path.** An SVG displacement filter in `backdrop-filter` samples the composed page with no capture, so it shows pseudo-elements, shadows, video and iframes. WebKit and Firefox don't support it, so it can't be the main path for an iOS-first library, and its optics would differ from our shader. Possibly a fidelity fallback where our reader can't draw something.
- **One canvas for a crowd.** It saves compositor layers, but needs a long eligibility list (`sceneIneligibility`: no opacity, filters, transforms other than scale or translate, backgrounds or negative z-index on the panel or anything between it and the root). It also loses correct stacking for elements between grouped panels. Revisit only if the benchmark shows layer count is the bottleneck.
- **Glass over glass.** Its layers draw members in document order into one canvas, and a later member reads the glass beneath through `slg_under` (one buffer copy per member). This is a workable model for our to-do, once flowing lenses share a canvas or a texture.
- **A `workerUrl` option** for pages whose Content-Security-Policy or loading setup (a CDN, no bundler) can't use `new URL(..., import.meta.url)`.

## Not worth adopting

- **Its scroll prediction.** OneGlass's sampler, assists and rubber-band handling are well ahead.
- **`foreignObject` capture.** It gives full CSS fidelity but costs whole-subtree serialisation and has canvas-tainting and timing problems in WebKit. Our reader's lazy, tile-scoped painting fits the fixed-lens design.
- **Precomputed displacement maps** (`displacementCache.ts`). Our optics are analytic in the shader.
- **Uniform diffing.** Our shader takes seven `vec4` uniforms per draw; there's nothing to save.
- **Context-loss handling.** We already handle `webglcontextlost` and `webglcontextrestored` in both backends.
- **Its look and motion**: presets, ripple and "elasticity" effects. Rida's demo stays the reference.

## Outcome (2026-11-29)

Measured with `playground/bench.html` (48 panels, 5 s, Chromium and WebKit headless):

- **The benchmark (1) found the two largest costs, and neither was on this list.** Every on-screen flowing lens redrew on every scroll frame, because its redraw key held the viewport's position (about 2,700 draws in 5 s, now 18). And any DOM change made every lens re-read, re-raster and re-upload its backdrop. Both are fixed in OneGlass's own terms: scroll-independent keys, and region-confined damage tracking, under which a live counter repaints about 2.6 sheets per change instead of every lens.
- **Zero-copy presentation (2): tried and reverted.** No measurable main-thread change. Chromium also can't read back a `bitmaprenderer` canvas showing a frame from a worker's WebGL context: it gives transparent pixels, which breaks pixel tests and page capture.
- **Batched reads (3) and a shared display list (4): done.** Scene reads during heavy DOM churn fell about tenfold.
- **Diagnostics (6): done.** `stats()` gained uploads, upload bytes, flowing main-thread time and a per-lens list.

## Suggested order

1. The benchmark fixture (1), with the extra counters (6) so it has something to read.
2. Zero-copy presentation (2) and the measure-then-render split (3). Both are small, and each gets measured.
3. A shared display list for flowing lenses (4).
4. Draggable lenses, built on tile resampling plus compositor-driven content (5).
