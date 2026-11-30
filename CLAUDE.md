# OneGlass

Liquid glass for the web: a WebGL engine that rebuilds the DOM under a glass element and refracts it, with React bindings. It is to be published as the npm package `oneglass` (the name was free at last check; not yet released). The visual and motion reference throughout is Rida's iOS 26-style web demo (bundles in `reference/rida`). An older engine ported from Aave's site ("aave-glass") was deleted when the repo became this library.

## Sources

The user's inspiration for the library:

- [Building glass for the web](https://aave.com/design/building-glass-for-the-web) (Aave's design write-up). The origin of the `aaveSwitch`/`aaveDome` presets and the old aave-glass port; see `reference/` and `docs/glass-components.md`.
- [Bypassing iOS Safari's 60 fps limit](https://rida.dev/blog/bypassing-ios-safari-60-fps-limit) (Rida). The source of the ProMotion work: `touchDisplayBoost`, `refreshBoost` and the native scroll controllers in the tab bar.
- [samasante/liquid-glass](https://github.com/samasante/liquid-glass) (Sam Asante). A derivation of Aave's lens principles into a headless React lens over the live DOM.
- Credits (package README) are a celebration of these influences, not a line-by-line audit: OneGlass adapts Rida's demo and blog techniques (not a verbatim copy of his engine); don't call anything an "original port" of Aave's code; thank Luca Perullo for the benchmark tooling.
- [lucaperullo/simple-liquid-glass](https://github.com/lucaperullo/simple-liquid-glass). Performance-optimized but opinionated, with tacky looks and animations that distract from what it does. Reviewed in `docs/simple-liquid-glass-review.md` (at 6.0.0): what to adopt, consider and skip, in order. Take its mechanics, not its aesthetics.

## Status (update when it changes)

- `main` as of 2026-11-29. Four PRs were merged there:
  - daltonlet/dalton-liquid-glass#1 (`scroll-containers`): element-scroller support, and the restructure into this workspace with the new React bindings.
  - daltonlet/dalton-liquid-glass#2 (`react-showcase`): `/showcase` and `/sandbox`, the rebuilt controls, typing and JSDoc, and engine fixes.
  - daltonlet/dalton-liquid-glass#4 (`engine-dx`): the DX pass in the engine (radius from CSS, scheme-following presets, lens states and `fallback.css`, reduced transparency, `TabBar.update`, `Lens.set`), the rebuilt `/showcase`, rewritten READMEs (the package README is the user-facing doc; the root README is a contributor guide), gradient tiling, bundler checks, control form support, the simple-liquid-glass review, and the flowing-lens performance pass with its benchmark.
  - daltonlet/dalton-liquid-glass#5 (`draggable-lenses`): lenses in motion drawn on the page thread, `bindDrag` and `<Glass drag>`, springing material transitions, nested-scroller damage instead of invalidation, and effect-free lens attachment in React. Drag, transitions and the showcase panel fix confirmed on the iPhone.
- Branch `nested-overscroll`, open as daltonlet/dalton-liquid-glass#6 (2026-11-29): Chrome's rubber band followed beside element scrollers, the ghost-bounce fix in `scroll-elastic.ts` with `tests/elastic_browser.py`, and `overscroll-behavior: none` honored by every bounce (`bounces`).
- Branch `showcase-polish` (local on top of `nested-overscroll`, not pushed, no PR yet; confirmed on the iPhone 2026-11-30; `glass-menu` merged in): lighter preset blur (`liquid` blur 1.5, refraction −36, dispersion 3), draggable showcase lenses, bar settings, glass sliders in the lab, the menu's single highlight, the canvas and video section with a real clip, the phone tab bar demo, and the reader's new CSS features.
- The menu rebuild (from branch `glass-menu`, merged 2026-11-30): three engine primitives (`anchorPopover`, `listNavigation`, `pressDragSelect`), `springEasing`, lenses that follow animated ancestors, and `tests/menu_browser.py`. Checked in the iOS Simulator; not yet on the iPhone.
- daltonlet/dalton-liquid-glass#6 is the only open PR, and the repo has no CI. Work on feature branches unless the user says a change can go straight to `main`. Commit, push or open PRs only when the user asks, and end commit messages with the Co-Authored-By line. PRs so far were merged with merge commits.
- The tracked root `.DS_Store` and untracked `.DS_Store` files are Finder noise: leave them out of commits.

## Working with the user

- **American spelling** everywhere: code, comments, docs and UI copy (color, center, behavior, gray, canceled). The repo was swept on 2026-11-30.

- **Fix things in the engine, not in React.** `oneglass/react` should stay a thin wrapper; every capability must work from `createGlassEngine` for any framework. Developer-facing material (README, showcase) should feel like a polished, ambitious library, even though the engine is deeply technical.
- They test on an iPhone 17 Pro Max (ProMotion, Safari), macOS Safari and macOS Chrome. On-device numbers come from the `?debug` frame meter in the playground tab bar demo, whose **Copy** button puts a plain-text report (device, user agent, frame and scroll-read stats) on the clipboard; they paste those reports back.
- Before asking for a device check, verify in the iOS Simulator (iPhone 17 Pro Max, Safari). Use short pulls when testing bounces: long top pulls trigger pull-to-refresh. Simulator frame rates aren't meaningful. The first swipe after a page load is often dropped.
- They want honest measurement over claims. If a meter or test could be fooling you, check that first (several "regressions" turned out to be meter artifacts).

## Layout

```
packages/oneglass/       the library
  src/index.ts           engine entry (`oneglass`): createGlassEngine, presets, controls, tab bar, motion
  src/react/             `oneglass/react`: index.tsx (components, hooks), runtime.ts (engine lifecycle)
  src/controls.css       `oneglass/controls.css`
  tsup.config.ts         two builds; see Build
apps/site/               Next.js 15 (App Router) demo site on the *built* package, port 4174
playground/              vanilla TS demos served from package source by scripts/vanilla.mjs, port 4173
tests/                   Playwright (Python) suites
docs/fixed-navbar-audit.md   measurements and design history for fixed glass, iOS, bounce, meter
docs/glass-components.md     Rida's and Aave's control mechanics, what's built
docs/simple-liquid-glass-review.md   what to take from simple-liquid-glass, in order
docs/images/                 README images (hero, presets; light and dark), captured from /showcase
reference/               Rida's and Aave's original bundles, for comparison only
```

## Commands

- `npm install` at the root (npm workspaces).
- `npm run dev`: build the package, then watch it (`tsup --watch`) and run the site at localhost:4174.
- `npm run playground`: the vanilla playground at 127.0.0.1:4173. Use `PORT=` to change the port and `HOST=0.0.0.0` to reach it from a phone. The user often keeps their own instance on 4173 with `HOST=0.0.0.0`; run yours on another port (4183 has been used) and pass it to the tests.
- `npm run build`, `npm run typecheck`: all workspaces.
- **Tests:** use Playwright 1.58, matching the cached browsers in `~/Library/Caches/ms-playwright`. System Python has no Playwright, so run `uv run -q --with playwright==1.58.0 python tests/<suite>.py`.
  - `site_browser.py [--url http://127.0.0.1:4174]`: client navigation across the home page, showcase, sandbox and tab bar demos; hydration warnings; theme toggle; controls; scroller alignment.
  - `tabbar_browser.py --url 'http://127.0.0.1:4183/playground/tabbar.html?tuner=off'`, and again with `&scroller`.
  - `navbar_browser.py --url http://127.0.0.1:4183/ --browsers webkit chromium`: pixel alignment of the fixed navbar.
  - `compositor_browser.py --vanilla http://127.0.0.1:4183 [--react http://127.0.0.1:4174]`: shared-backend lenses, the controls, and the navbar on both stacks.
  - `elastic_browser.py --url http://127.0.0.1:4183`: Chrome's rubber-band model driven with timed wheel streams (Chromium only): one bounce per fling whatever its tail does, a second for a real new gesture, none under `overscroll-behavior: none`. Run it after any change to `scroll-elastic.ts`.
  - `menu_browser.py --url http://127.0.0.1:4183 [--react http://127.0.0.1:4174]`: the menu at the iPhone's layout. The side is kept while the page scrolls past where the other side would fit and while the viewport shrinks. The panel keeps its offset from the button on every frame, and scrolling costs no invalidations and no flowing redraws. Opening animates only `transform`/`opacity`; also checks keyboard, typeahead, press-drag-select and dismissal. Before the rebuild it failed: side flips, 210 px of drift, about 104 invalidations per 120-frame scroll. Run it after any change to the menu, `popover.ts` or `list-navigation.ts`.
  - `reader_browser.py --url http://127.0.0.1:4183`: scene reader fidelity per CSS feature (`playground/reader.html`). Run it after any reader change.
  - `damage_browser.py --url http://127.0.0.1:4183`: damage tracking against full repaints, for flowing panels and the fixed bar. Run it after any change to invalidation, damage or the reader.
  - `bench_browser.py --url http://127.0.0.1:4183 [--configs 'n=48&mode=scroll' …] [--query 'worker=off'] [--viewport 440x796 --scale 3]`: runs `playground/bench.html` and prints its reports. Headless frame rates say little; compare main-thread ms/s and the engine counters between builds. The iPhone's layout (`--viewport 440x796 --scale 3`) reproduced the phone's main-thread cost headless where 1280-wide runs hid it; profile with CDP `Profiler` sampling to find hot spots.
  - Default browsers include Firefox, which isn't routinely run; pass `--browsers webkit chromium`.
- **Production build:** `cd apps/site && NODE_ENV=production npx next build`. It shares `.next` with `next dev`, so stop the dev server first.

## Architecture

### Engine (`packages/oneglass/src`)

- `createGlassEngine(options)` creates scenes, `engine.createScene({ root })`. A root is the page (`document` or `document.body`) or an element scroller. `scene.attachLens(element, material, { fixed?, overflow?, onScheme? })` returns a `Lens` (`update` merges, `set` replaces, `invalidate`, `scheme()`, `dispose`). `engine.stats()`, `engine.tune()` and `engine.measureFrames()` support debugging.
- **Material transitions** (`lens-material.ts`): `update`/`set` spring from the material on screen to the new one (`materialSpring`, ζ1 r0.35; `mixResolved` interpolates every parameter and the tint, `radius` and `inspection` jump); `{ transition: false }` or a spring per call, React `transition` prop. Changes from the element (radius, scheme, reduced transparency) jump, in step with the page. Each step calls the lens's `onFrame` (flowing: `restyled()` + `wake()`; fixed: `sample()`); a hover spring costs about 23–44 redraws and no sheet repaints. Control thumbs pass `transition: false`: their lift spring already eases them.
- **Material resolution** (`lens-material.ts`, `host-style.ts`, `resolveMaterial` in `material.ts`), shared by both kinds of lens. A material as written may carry `preset` and `scheme` (`auto` | `light` | `dark`). The lens resolves it against its host's computed style: preset (its `dark` variant where the host's used `color-scheme` is dark; `liquid` → `liquidDark`), then the material's own fields, then `radius` from the host's CSS `border-radius` (largest corner) when unset, then reduced transparency (`prefers-reduced-transparency`, engine option `reducedTransparency`, default true: blur ≥ 20, tint 0.86 toward #f2f2f7 / #1c1c1e). Style is re-read on attach, resize, style/class mutations on ancestors, scene invalidation and media changes, never per frame.
- **Lens state:** every host carries `data-glass` = `pending` | `live` | `unavailable` (no WebGL 2). `oneglass/fallback.css` styles the non-live states with `backdrop-filter` at zero specificity; React renders `data-glass="pending"` in server markup.
- **Two kinds of lens.**
  - **Fixed lens** (`fixed-document.ts`, `document-output.ts`, `document-surface.ts`, `document.worker.ts`): glass that stays put while content scrolls beneath it. It is chosen for `position: fixed` hosts with no transformed or filtered ancestor (`isViewportFixed`), or when you pass `{ fixed: true }`.
    - Each fixed lens has its own canvas, transferred to a worker (OffscreenCanvas) where possible.
    - A ring of 128 CSS px tiles covers the lens's horizontal span of the document, painted ahead of travel.
    - A phase-locked sampler (`scroll-sampler.ts`) reads the scroll offset twice per display frame, 1 ms before each half-frame (Rida's schedule), and draws from resident tiles. Ordinary scrolling sends positions, not pixels.
    - The scroll lead is clamped so it never cancels overscroll.
    - The prefetch window (`wanted`) is sized from `prefetchSpeed` (rises at once, decays over ~0.6 s) and counts as moving for 300 ms after the last change; within one scroll in one direction its look-ahead only grows (`heldAhead`). On iOS, stale-read streaks drop `velocity` to 0 and the catch-up spikes it to ~3× the real speed; a window that followed it swung by 3–4 tiles every few frames and, on an 18-slot ring, evicted and repainted the tiles at both ends (about 260 repaints in a 5 s run). `stats().tileTrace` and the benchmark's "fixed ring" lines show repeat paints and why.
  - **Shared-backend ("flowing") lens** (`backend.ts`, `render.worker.ts`): every other lens (cards, buttons, control thumbs). It redraws when it or its backdrop changes, and only while on screen.
    - The engine draws all flowing lenses in phases per frame (`drawFlowing`): every lens `prepare`s (measure, restyle, read, raster, key), then each renders in turn, then all check they're still in place (reads), then all present (writes). On the main-thread renderer each frame is the shared canvas, so it presents straight after rendering.
    - The redraw key holds the lens and its clip in scene space. A page lens's clip is the whole lens (the viewport hides nothing it needs hiding), so scrolling never redraws a page lens; an element scroller's lens is clipped to its port. An off-screen lens keeps its last frame and `last` key for when it scrolls back.
    - A page lens caches its scene-space rect per content version (`placed`), cleared by its resize and attribute observers and `invalidate()`, so scroll frames read no layout; lenses under a `fixed` or `sticky` ancestor (`pinned`, such as a menu in its popover) measure every frame. On an iPhone, per-frame `getBoundingClientRect` for 48 lenses cost 75 ms/s while scrolling, which headless desktop runs didn't show.
    - Flowing lenses share one display list per content version (`flowingList`: the viewport plus 256 px across and a screen above and below, and the asking lens's area), read only by a lens that repaints.
    - Within the prepare and check phases, scene geometry and the viewport are read once (`frameGeometry`, `frameViewport`, only while `phasing`). An off-screen lens returns before restyling: checked first, a never-painted lens re-read its host style every frame (that was most of the phone's cost).
    - **Lenses in motion** (moved relative to the scene in the last 300 ms: dragged, animated, or an element scroller moving content under a lens beside it) render synchronously on the page thread (`mover`, an engine-level `makeOptics` canvas, from the lens's resident sheet) before any worker job, so the glass is presented in the frame that moved it; the frame loop keeps running every frame until `motionUntil`. Their sheets get a 160 px margin. At rest the lens returns to the worker; the two renders are pixel-identical. `stats()` counts `movingFrames` and `movingOnTime`.
    - **Animated ancestors:** a page lens whose host or an ancestor is moved by a running time-based animation (Web Animations, CSS transitions or animations; `frameAnimated`, one `document.getAnimations()` per frame, skipping scroll-driven and endless ones) is measured every frame instead of from `placed`. The frame loop is kept awake until the animation ends, so the lens follows it as a lens in motion. The check runs only when a lens measures afresh, so a starting animation has to come with a style, class or `hidden` change somewhere the placement observer sees it; `anchorPopover` sets `pointer-events` when it opens and closes. Before this, a lens measured mid-animation cached that rect until the next content change.
    - A sheet's margin is 16 px for an in-flow host (it moves only with layout) and 80 px for a positioned or transformed host or one that has left its sheet (`roamed`); the compositor test moves a lens 24 px and expects no repaint. A frame is discarded only when the lens moved while it rendered; newer content redraws on the next frame.
- **Damage tracking** (`damageRegion`, `damage`, `affected` in `index.ts`): the reader records every visited element's box (`ReadOptions.boxes`). A mutation batch is confined to a region when each change's nearest recorded non-inline box is unchanged in place and size and doesn't overflow; the region is that box with every recorded box inside it (old paint), plus the changed and added elements as they are now (new paint), capped at 300 elements. Anything else is a full `invalidate()`. Flowing lenses repaint only for damage under what they sample (`need`); damage in a sheet's margin is remembered (`marginStale`) and repaints if the lens moves within the sheet. Fixed lenses keep their document list (still valid outside the region), mark only the touched tiles stale and repaint each from a read of its own area (`patches`, `readTile`); past 64 regions they read the whole document again (a patch covered by an earlier one isn't added). Stale tiles away from the lens wait until damage has been quiet for 250 ms (`DAMAGE_SETTLE_MS`); under the lens they repaint at once. A scroller nested in a scene damages its own box per scroll event (`nestedScrolls` in `stats()`) instead of invalidating the scene: before, the showcase's row panel invalidated the whole page every frame it scrolled (72 scene reads and about 110 MB of uploads in 3 s; now 1–2 reads and 25–43 MB). Lenses restyle only for damage over them (fixed lenses on any damage). `tests/damage_browser.py` checks it: damage-path pixels of the flowing panels and the fixed bar against a full repaint, and that the glass over the counter changed at all; also a nested scroller under the bar and panels, including tiles the bar deferred.
- **Scene reader** (`scene-reader.ts`): walks the DOM into a display list, which is rasterized into tiles.
  - It reads text at browser-measured positions, solid and linear/radial/repeating gradients, borders, per-corner radii, opacity, same-origin images, and *registered* canvas and video (`scene.registerSource`).
  - Gradient layers follow `background-size`, `background-position-x/-y` (computed length-percentages, `calc()` included) and `background-repeat` (`space`/`round` drawn as `repeat`): `layerTiling` and `eachTile` paint the layer once per tile, capped at 4096 tiles (past that, drawn once). The ruled-stripe fast path still handles stripes that tile from the box's origin.
  - Box shadows (`parseShadows`, `shadowPainter`): outer ones drawn away from the canvas with the shadow offset back, clipped out of the box (even-odd); inset ones as a frame whose shadow falls inward. Canvas shadow blur and offsets ignore the transform, so they're scaled to the tile. `paintBox` draws a box in CSS order (outer shadow, background, images, inset shadow, borders) for elements and pseudo-elements; a solid background is a filled shape, unclipped, so a blur filter spreads past it.
  - `conic-gradient` (and repeating) via `createConicGradient`, start angle −90° (CSS starts at the top); stops in degrees.
  - `url()` backgrounds: loaded once per page (`backgroundImage`, cross-origin with `crossOrigin = 'anonymous'`, left out if CORS fails, SVG skipped), tiled by `layerTiling` with the image's own size (`auto`, `cover`, `contain`); `onImageLoad` tells the engine, which invalidates its scenes.
  - `::before`/`::after` only when absolutely positioned against their own positioned element (computed insets and size are the used ones then); read only for positioned, visible elements, since pseudo styles are costly in WebKit.
  - `filter`: a filtered element draws into a layer (`layer`/`unlayer` ops; `raster` keeps a stack of contexts, layers pooled per depth), composited under its parent's clips and opacity, so the filter applies to the group as in CSS. Where the canvas really has `filter` (`canvasFilters`: one pixel drawn through `invert(1)` and read back; Safari exposes the property without applying it, which first drew the filter tile unfiltered on iOS) it's applied at that drawImage, lengths scaled to the tile (Chromium takes device pixels). WebKit's canvas has none, so `applyFilter` does it on the layer's pixels: consecutive color functions composed into one Filter Effects matrix, `blur` as three box blurs on premultiplied color, `drop-shadow` as a canvas shadow. Ops inside a blurred element reach further (`spill`, from `filterReach`). A `layer` op carries its page rect: a tile or sheet that misses it skips the whole layer, and one that meets it clears, filters, reads back and composites only that device-pixel region. Uncut, one grayscale tile on the showcase sent every navbar and tab bar tile (2560 × 256) through a full readback in Safari once detection was right, and the bars dropped frames badly; culling took headless WebKit's fixed-tile raster from 87 to 24 ms/s. Never describe this as unsupported in Safari: the library's point is that the glass works there.
  - 2D transforms (`ownTransform`: `translate`, `rotate`, `scale`, then `transform`): the subtree is drawn in the element's untransformed layout space (`frame`) with the canvas transformed. Boxes are placed by center (an affine map takes a box's center to its bounding box's center) with `offsetWidth`/`offsetHeight` as size; words likewise, drawn at their font size and measured width. Transform properties are read only when the page box and layout size disagree (or inside a frame). 3D transforms draw at their bounding box.
  - Text: words at browser-measured positions (so line height and wrapping are the browser's), `letter-spacing` through the canvas where supported and the fit to the measured width otherwise, and `text-shadow` (drawn away with the shadow offset back through the current transform; word cull bounds grow by its reach).
  - Videos: each frame is copied once (`videoFrame`, keyed by `currentTime`) and shared by every lens over it; Chromium's raster for the showcase video fell from 80 to 24 ms/s.
  - It skips `[data-glass-exclude]`, other lenses (`[data-glass-lens]`), in-flow pseudo-elements, and closed `<details>` content.
  - `tests/reader_browser.py` checks each feature on `playground/reader.html`: a flat inspection lens over each tile against the browser's own drawing (hidden with an `!important` rule: the engine sets canvas visibility as it presents). Against the previous reader, all 13 tiles failed; now all pass, filters included in WebKit.
  - For fixed lenses it skips fixed elements other than the root.
  - The ground (fill behind everything) is the nearest opaque background up the tree.
  - Gradient stops to `transparent` take their neighbors' color at zero alpha, as CSS's premultiplied interpolation does.
  - A `MutationObserver` on the root invalidates the scene on DOM changes; anything that rewrites its own text often should be `data-glass-exclude`.
- **Scroll sources** (`scroll-source.ts`): `pageScroll()` and `elementScroll(el)` give the offset, maximum, height, content origin and port. All fixed-lens scroll handling goes through these.
- **Materials** (`material.ts`):
  - `GlassMaterial`: every field optional, with JSDoc giving default and range.
  - `parameters`: the table of key, label, group, default, comfortable range, hard limit and unit; the UIs are generated from it.
  - `presets`: literal-keyed, with `PresetName`, `presetNames`, `isPresetName`. Blur is kept light so the refraction reads (heavy blur looks like CSS `backdrop-filter` and hides the point): `liquid`/`liquidDark` blur 1.5, refraction −36, dispersion 3 (Rida's fit used σ10); `frosted` 11, `smoked` 7, `studio` 2. There are 11: liquid, liquidDark, clear, magnifier, aaveSwitch, aaveDome, studio, frosted, smoked, bubble, crystal. Presets leave `radius` to the element.
  - `mixMaterial` expands presets (light variants) and leaves `radius` unset when both ends do. The glass shape comes from material `radius` when set, otherwise from CSS `border-radius`.
  - `PresetName` is a hand-written union (presets `satisfies Record<PresetName, GlassPreset>`), so `GlassMaterial.preset` can refer to it without a type cycle.
- **Optics** (`optics.ts`): WebGL 2 shaders. They cover the rim (bevel, curvature, refraction, dispersion), magnification, frost (separable Gaussian in a chosen gamma), tone curve and tint, and the light terms. A layered surface (bar plus platter plus glyph texture) is used by the tab bar.
- **Motion** (`motion.ts`):
  - `Spring` (Rida's ζ/response model, closed form), `liftMachine` (`tabLift`, `switchLift`), `deform` (velocity squash), `rubberBand`, `softLimit`, `animator`.
  - `scrollKeepalive(scroller?)`: a scroll-driven animation that keeps WebKit delivering fresh offsets. It is per scroller, using a named `scroll-timeline` for element scrollers.
  - `touchDisplayBoost` keeps ProMotion at full rate while touching; `refreshBoost` likewise.
- **Menu and its primitives** (`menu.ts`, `popover.ts`, `list-navigation.ts`), built for a future `bindSelect` to share:
  - `anchorPopover(anchor, surface, options)`:
    - Puts the surface in the top layer (`popover="manual"`) and marks it `data-glass-exclude`, so moving or animating it repaints nothing beneath.
    - Picks the side once, at open: `side` if the surface fits there in the visual viewport, else the other side, else the roomier one, with `--lg-popover-room` capping the height. It never flips while open; window resizes and the surface's own resizes re-place it on the same side.
    - Placement: over a scrolling page the surface is `position: absolute` in page coordinates (a top-layer box's containing block is the initial containing block, which scrolls with the page), so the compositor carries it. An anchor under a fixed element gets a fixed surface. Scrolls of an element scroller around the anchor (or the page, for a sticky anchor) re-place it in a frame callback, and it is dismissed once the anchor leaves the scroller's port.
    - Opening and closing are Web Animations of `transform` (from an 18 px seed on the anchor's center, `transform-origin` set there) and `opacity`, eased with `springEasing`; the content settles from 1.3× (no blur filter). Interrupting reverses from the computed transform. Closing hides at `visible` (95 % of the way) and sets `pointer-events: none` at once.
    - Dismissal: Escape and a mouse or pen press outside dismiss at once. A touch outside dismisses on `pointerup`, and a touch the browser cancels (a scroll) leaves the surface open.
  - `listNavigation(list)` keeps one highlight (`data-active`): the item under the pointer or the focused one, moving at once (separate `:hover` and focus highlights showed two items and cross-faded, which read as flicker). Focus roves over `tabindex="-1"` items; `key(e)` handles arrows (wrapping), Home/End/PageUp/PageDown and typeahead (700 ms buffer; repeating one letter cycles).
  - `pressDragSelect(trigger, options)`: a 160 ms hold, or a 7 px mouse/pen move, starts it, and the item under the pointer is highlighted. Release over an item picks it; release elsewhere leaves the list open. A non-passive `touchmove` cancels scrolling once it has started. `consumeClick()` swallows the click that ends a drag-select.
  - `bindMenu` wires them together: `aria-haspopup`, `role="menu"`/`menuitem`, ArrowDown/Up on the button opens onto the first/last item, Tab away closes, and a pick by keyboard (a trusted click with `detail` 0) returns focus to the button (a synthetic pick from press-drag doesn't, or Safari showed a focus ring).
  - Measured before the rebuild (playground, 440 × 796 @3): with the menu open, every scroll event re-ran `place()`. That wrote the panel's style, and since the panel wasn't excluded, the scene saw a moved box: about 104 full invalidations, 274 sheet rasterizations and 596 ms of flowing main thread (Chromium) per 120-frame scroll, with the side re-chosen on every event. After: 0 invalidations, 0 flowing redraws, 2 ms. The panel's glass is a flowing lens that rides with the page, so a fixed lens wasn't needed; it renders on the page thread only during the ~27 frames of open or close (about 1.6 ms a frame in WebKit).
- **Controls** (`controls.ts`, `controls.css`): `GlassSlider` fixes its `defaultValue` at mount: React kept a changing `defaultValue` in the value attribute, which moved an untouched range input by itself, so the controlled `value` effect saw no change and the thumb stayed put. `bindDrag` (pointer, touch and arrow keys move an element by the CSS `translate` property, inside `bounds` with a rubber band, then glide and settle on a spring; `touch-action: none` plus a non-passive `touchmove` that cancels while held, because Safari doesn't pass a runtime `touch-action` to children already styled, so a drag starting on a label scrolled the page), `bindSwitch` (option `field`: a checkbox or getter kept in step for forms), `bindSlider`, `bindMenu` (`set(open)`, `open`, `side`; skips `disabled` / `aria-disabled` items) and `thumbRest`/`thumbHeld`. `tab-bar.ts` holds `createTabBar`: a fixed layered lens, a transparent native scroll-snap controller for touch, and glyphs rasterized to an RG texture. `bar.update(next)` changes items, label, materials, colors and `onChange` in place (only `overflow` needs a new bar). Defaults: bar `{ preset: 'liquid' }`, lens `{ preset: 'magnifier' }`, ink from the host's CSS `color`, selected ink from `accent-color`, platter by scheme; colors re-read through the lens's `onScheme`.
- The site's `/showcase` "Flowing" card uses `drag={{ onHold }}`; `/sandbox`'s round lens uses `drag`; the playground's studies lens uses `bindDrag`.
- Live sources: per frame, a fixed lens repaints only the tiles it shows (its prefetched neighbors catch up twice a second; a video beside the navbar repainted a neighbor tile of each bar 36 times a second), and videos with frame callbacks don't also repaint on `timeupdate`. The showcase video's backdrop repaints fell from 132 to 69 a second (its two lenses at 30 fps). Still to do: a GPU path that uploads each video frame once as its own texture instead of re-rasterizing and re-uploading each lens's sheet.
- A fixed lens beside its element scroller re-places on a page or outer scroll only when that scroll moves the scroller relative to the lens (not when it carries both, as the showcase's phone demo frame does); its visual viewport scroll handler only wakes it. The phone tab bar had redrawn every frame of a page scroll.
- `bindDrag` hides the focus outline unless `focusRing: true` (an inline `outline: none`, restored on dispose), and a press focuses with `focusVisible: false`.
- While a drag holds the pointer, `bindDrag` also cancels `selectstart` and `dragstart` page-wide and the element's own `mousedown`: desktop Safari could still begin a selection whose autoscroll scrolled the page under the glass (the lab lens over its heading).
- `bindDrag` cancels a mouse press's default (no text selection; it focuses the element itself), turns off selection page-wide while held (prefixed too, for Safari), and turns off the iOS long-press callout.
- Fixed lenses set `isolation: isolate` on their host (their canvas is at z-index −1): a `position: fixed` host contains it anyway, but a host beside an element scroller didn't, and its glass painted behind the frame's background. `createTabBar` takes the fixed path (`fixed: true`) for a host outside its scene's scroller (`scene.root`, now on `GlassScene`), so a tab bar works in a scrolling frame inside the page (the showcase's phone demo).
- `frame-meter.ts`: per-lens frame counting on the sampler clock. A skip counts only when the page had a device or output pixel to move.

### React (`src/react`)

- `GlassRuntime` (runtime.ts) owns one engine per `GlassProvider`; there is a module default when no provider exists.
  - The engine is created lazily on first use in the browser, never on the server.
  - Engine and scenes are reference-counted and released **250 ms after** the last user, so Strict Mode's double effects and client navigations that swap a page's lenses keep the engine and its tiles.
- `bindScene` attaches in a **microtask** at the end of the commit, so every `GlassScroller` in that commit has mounted first, whatever the tree order. `Glass` calls it from its **ref callback** (no effect: cleanup returned for React 19, the `null` call handled for React 18; detaching waits a microtask, so a re-run for the same element and settings, such as an inline forwarded ref, keeps the lens). `useLens`, `useGlassScene`, `useGlassSource` and the controls call it from `useSceneEffect` (a layout effect). Material changes are the one effect per lens, keyed on the material's JSON. `useGlassEngine` reads the runtime's engine through `useSyncExternalStore` and doesn't start it. The only `useEffect` is `useClientLayoutEffect`'s server fallback.
  - A lens follows, in order: an explicit `scroller` ref, the nearest `GlassScroller` (context holds a ref), the runtime's primary scroller, then the page.
  - `GlassScroller` registers itself as primary in its ref callback; lenses subscribe and move if it changes.
- **Exports:**
  - Components: `Glass` (polymorphic `as`, `preset`, `material`, `fixed`, `overflow`, `scroller`, `lensRef` as object or callback, `drag`), `GlassProvider`, `GlassScroller` (`primary`), `GlassTabBar`.
  - Controls: `GlassSwitch` and `GlassSlider` (controlled or uncontrolled), `GlassMenu` (`items: { label, href?, onSelect?, separator?, disabled?, icon? }`, `preset`, `side`, `align`; renders a `div role="menu"` panel).
  - Hooks: `useLens`, `useGlassDrag`, `useGlassEngine`, `useGlassScene`, `useGlassSource`.
- **Server-rendering rules:** nothing touches `window` or `document` at import or during render. Components render plain markup and attach glass in layout effects or microtasks. `useClientLayoutEffect` falls back to `useEffect` on the server.
- Material changes apply in place via a JSON key and `lens.set()` (so removed keys revert); `preset` is passed to the engine inside the material. Changing `fixed`, `overflow` or the scroller reattaches the lens. `GlassTabBar` creates its bar once per scene and `overflow`, and calls `bar.update()` for everything else.

### Build (`packages/oneglass/tsup.config.ts`)

- **Config 1:** the core and both workers as separate self-contained entries (no splitting). The `worker-urls` plugin rewrites `new URL('./x.worker.ts', import.meta.url)` to `.js`, so app bundlers (verified with Next's webpack) bundle the workers. `onSuccess` copies `controls.css`.
- **Config 2:** the React entry.
  - React and `oneglass` are external. The `shared-core` plugin maps the `oneglass` import to `./index.js` in the JS, so there is one engine module, while the types keep `import … from 'oneglass'`.
  - Its `'use client'` banner needs `treeshake: false`, or Rollup strips it.
- `clean` is only in the `build` script, never in the watch configs.
- Source imports inside `src/react` use the package name `oneglass`, mapped via tsconfig `paths`.

### Site (`apps/site`)

- `next.config.ts` sets `experimental.externalDir`, because the engine demos import playground files (`publication.mjs`, `tuner.ts`, `tabbar-content.ts`, CSS) from the repo root.
- `app/layout.tsx` wraps everything in `GlassProvider`. `/` has glass cards rendered from a server component.
- `/showcase` (`app/showcase/`), one file per section, in reading order:
  - `showcase.tsx`: the shell (navbar, theme toggle, footer with engine stats) and a `GlassTabBar` that follows the section in view.
  - `hero.tsx`: a stage of lenses with a "Glass / What it sees" switch that toggles `inspection`; its round lens is draggable (it passes under the card, which can't refract it).
  - `how.tsx`: read → paint → refract, then fixed (lens over a scroll panel) vs flowing (hover card).
  - `presets.tsx`: every preset over the same small swatch, plus "Your own"; a tile opens the lab.
  - `material-lab.tsx`: every parameter, generated from `parameters`, with the JSX for the result.
  - `parts.tsx`: switch, slider, menu, and a phone-sized screen with its own `GlassTabBar` beside its scroller; then canvas and video (`useGlassSource`): a real clip (`public/media/glass-loop.mp4`, made with ffmpeg: gradient, stripes and a drifting word, forward then reversed so it loops) under a glass control bar and a draggable magnifier.
  - `bar-settings.tsx`: the navbar button and panel (preset, blur, refraction, color fringe, remembered) for the navbar's and tab bar's glass. A solid card, not glass: a held slider thumb would magnify the page behind a glass panel.
  - `start.tsx`: React / any-framework steps, and "What the glass can see", a grid of tiles each with a magnifying lens over features the reader does (✓) and doesn't (✕) draw. Keep that grid honest when the reader changes.
  - Helpers: `section.tsx`, `art.tsx` (backdrops as real elements), `code.tsx` (tiny highlighter), `theme.ts` (Light/System/Dark; `data-theme` and `color-scheme` on `.sc`; remembered in localStorage).
  - All chrome uses `liquid`, which follows the theme's `color-scheme` by itself; the tab bar's ink and accent come from CSS `color` and `accent-color`.
- `/sandbox`: one server-component file with inline styles, meant for editing in the IDE.
- `/navbar`, `/studies` and `/tab-bar` (`?scroller`) are the engine demos, the React twins of the playground pages.

### Playground

- `index.html` is the fixed navbar over a long publication, with the tuner. `studies.html` has a draggable lens, a scroll panel, the controls and a live canvas. `tabbar.html` is the tab bar demo, the main device-test page.
- **Tab bar flags:**
  - `?debug`: meter overlay with Copy.
  - `?scroller`: content in a full-screen element scroller.
  - Features off, for A/B: `?keepalive=off`, `?boost=off`, `?subpixel=off`, `?touch=off`, `?momentum=off`.
  - `?transitionscale=N`, `?preset=`, `?tuner=off`, `?worker=off`.
- **Probes:** `scroll-probe.html` (`?mode=element`) measures how often the page sees a new scroll offset. `bounce-probe.html` records what the page sees during rubber-band overscroll. Both have Copy.
- **Benchmark:** `bench.html` (also `?mode=drag`: one magnifier moved every frame by a transform; the report gives the share of page frames whose glass was on time) (its Copy falls back to `copyLegacy` from `meter.ts` over plain http) puts N flowing 200 × 120 panels (and a fixed bar) over bands of gradients, stripes and type, scrolls by script and reports page frame pacing, main-thread ms/s for flowing glass and fixed tiles, long tasks (Chromium) and the engine's counters, with Copy. Flags: `?n=48`, `?preset=`, `?mode=scroll|mutate|churn|idle` (`mutate` ticks one live counter under a panel, `churn` rewrites every band's headline), `?seconds=`, `?speed=`, `?fixed=off`, `?worker=off`, `?auto`. `window.__bench` has `run`, `ready`, `engine` and `scene`.

## Browser findings (details in docs/fixed-navbar-audit.md)

- **iOS Safari scroll reads.** The page gets a new document scroll offset on only about 66% of frames (around 77 positions a second at 120 Hz). An overflow element gets about 83% (around 103 a second) in the probe. In the tab bar demo with `?scroller`, the meter showed 71% fresh reads and glass on time on 93–96% of frames at 111–115 fps.
- **Mitigations in fixed lenses:**
  - **Sub-pixel recovery:** WebKit rounds `scrollY` to whole pixels; this is disabled after the first fractional read.
  - **Touch assist:** while one finger drags, position = constant − fingerY, calibrated against reads and never behind the latest read.
  - **Momentum assist:** a one-frame fill at the latest read speed after release.
  - **Keepalive:** during iOS toolbar transitions, offsets otherwise arrive about 10 times a second.
  - **Display boost.**
- **iOS toolbars:** Safari treats a fixed element ending within about 3 px of the viewport bottom as a toolbar, so canvases stay at least 8 px clear. Canvas insets shrink past what's needed by 12 px and regrow only when a tab lens lifts, to avoid reallocations. A full-screen fixed element scroller isn't drawn beneath Safari's floating toolbar, and element scrolling doesn't minimize the toolbars.
- **Rubber band:**
  - iOS: the top bounce is invisible to the page; the bottom shows in `scrollY` and `visualViewport.offsetTop`.
  - macOS Safari: `scrollY` goes negative or past the maximum.
  - Chrome on macOS: compositor-only and invisible, so `scroll-elastic.ts` re-runs Blink's model from wheel events:
    - stretch = force / 20, with a 10 px threshold;
    - return (s₀ + v·t·0.31)·e^(−20t/1.6);
    - the rest of a gesture after its bounce is ignored;
    - after a bounce, a new gesture needs evidence beyond one event (a single stray reversal or pause in a momentum tail gave a ghost second bounce): a sign (a pause over 120 ms, counting zero-delta events as part of the stream; a reversal of at least 2 px; growth above 2×max(last 3) + 4) makes a candidate, and the next events confirm it by growing 2 px past it and past the tail it interrupted, or by following another pause; three growing deltas in a row (+6 px) confirm outright (fingers back during a bounce); leaving the edge, judged by position, confirms at once.
    - Used by fixed lenses (page or element scroller) and, per element-scroller scene, by flowing lenses *beside* the scroller (`beside` in `index.ts`: the scene's `world.y` shifts by the stretch, read at the frame's start, `frameStarted`, so prepare and check agree). A lens *inside* the scroller moves with the content and needs nothing. `bounce_check` (wheel past the showcase panel's top in headless Chromium, which runs the model too) saw the lens stretch and return to its resting pixels.
  - `overscroll-behavior: none` turns off every bounce OneGlass draws, through `bounces(element, axis)` in `motion.ts`: the Chrome model (scroller, or the page's `html`/`body`), the tab bar's edge band (bar host), the slider (input or its root) and switch (button) overshoot, and `bindDrag`'s edge band (the dragged element). Read at the start of each gesture. `contain` keeps them. Safari's own bounces need nothing: with `none` it doesn't bounce, so there is nothing to follow.
- **WebKit noise:** it reports loads canceled by navigation (module workers, Next.js prefetches) as page errors. `compositor_browser.py` filters exactly those two messages.

## Control specs (from Rida's bundles)

- **Switch:**
  - 64 × 28 capsule track. The 28 is inferred from the 2 px inset; Rida's CSS isn't in `reference/`.
  - White thumb 37 × 24, 2 px from the ends, growing to 59 × 39.3 while held and clearing to glass over lift 0.05→0.6.
  - Track off/on: light rgb(197,197,199)/rgb(52,199,89), dark rgb(90,90,94)/rgb(48,209,88).
  - Held shadow: light 0.1 / 4.5 / 6, dark 0.4 / 5 / 5.
  - Lift springs: rise ζ0.5 r0.19, fall ζ1 r0.35. Flip at 18 px, back at 13 px. Thumb follows with τ 78 ms. Hit area +10 px.
- **Slider** (Rida has none; modeled on his scroll tracker): 6 px groove, rgb(120 120 128/.2) light and rgb(235 235 245/.2) dark; accent fill rgb(0 136 255); the switch's thumb.
- **Menu** (his contents menu):
  - Button: 48 px.
  - Panel: 264 wide, radius 32, padding 10; rows 42 tall, 18 px inline padding, 16.4 px text at line-height 20.33; highlight pill radius 21 at rgb(0 0 0/.11) light and rgb(255 255 255/.12) dark; separators 1 px, inset 14.
  - Open ζ0.75 r0.35 from an 18 px seed on the button; close ζ0.8 r0.49; content settles from 1.3× (Rida adds a blur; dropped as a filter on a large layer); panel shadow 0 8px 48px rgb(0 0 0/.12). Hold to open after 0.16 s.
  - Rida animates `clip-path`, which WebKit runs on the main thread; `anchorPopover` scales the panel with a compositor `transform` instead, and the glass inside follows it frame by frame (see Animated ancestors).
- **Tab bar:** 66 bar, 57 platter, platter 1.102 × slot pitch. The lens grows to 1.5× and uses the `magnifier` material. Springs: tap ζ0.8 r0.45, snap ζ1 r0.3, follow ζ0.75 r0.3.

## Gotchas

- Lenses that move with the page draw only on screen; in tests, scroll them into view before waiting. At 430 px wide, only the on-screen preset tiles draw.
- The showcase's fixed tab bar covers its footer links. Tests use `locator.dispatch_event('click')` for them.
- Magnifying lenses push content near their edge out of view; a small lens over a thin feature (a border line) can look as if the reader missed it. Check with `inspection` before calling it a reader bug.
- To regenerate the README images, screenshot `.sc-stage` and `.preset-grid` at 1200 px wide, 2× scale, in each `color_scheme`, then resize to 1600 px JPEGs (`sips`).
- `next build` fails prerendering `/404` with "<Html> should not be imported" when the shell's `NODE_ENV` isn't `production`. The user's shell sets `development`.
- Stopping a background `npm run dev -w oneglass` (or `tsup --watch`) can orphan the watcher, still running an old config. If `dist/` files vanish, check `ps aux | grep "tsup --watch"`.
- Prettier on older engine files (`index.ts`, `material.ts`) reformats far more than you touched, because they weren't Prettier-clean. Format only new or touched files, and keep compact material objects under `// prettier-ignore`.
- A grid column containing a code sample needs `minmax(0, 1fr)`, or it widens the page on phones and pushes fixed bars off-screen.
- Transforms are fine on a lens host (the bounds include them), but not on an ancestor of a fixed lens; that turns off the fixed path.
- **Testing the package in another app:** install an `npm pack` tarball, not a `file:` link. A link resolves `react` from this repo's `node_modules`, giving two Reacts ("Invalid hook call"). Next writes `moduleResolution: "node"` into new tsconfigs, which ignores `exports`; `typesVersions` and top-level `types`/`main` in package.json cover it.
- WebKit refuses some ports outright (4190, the ManageSieve port, among them: "Not allowed to use restricted network port"). Pick another if a WebKit test loads a blank page.
- The background `tsup --watch` can stop rebuilding (seen after a `git stash` / `stash pop`); a test that sees old behavior may be reading a stale `dist/`. Check `dist/` for the change and run `npx tsup` in `packages/oneglass` (no clean) to rebuild once.
- `tsup --watch` rebuilds only when TypeScript changes, so edits to `controls.css` or `fallback.css` don't reach `dist/` until a full build (or copy them by hand).
- Two WebGL 2 contexts exist once a lens moves: the shared backend's and the page-thread `mover`'s. A test that grabs "the" context must take the first one created. A lens counts as in motion for 300 ms after it moves; a test that needs the worker path must wait that out.
- Element refs passed to engine bindings from React should be getters (`() => ref.current`), as `lens` and `field` are: a ref read once in a layout effect was `null` for a sibling element under Strict Mode in Next's dev build.

## To do

- [x] **Multi-lens benchmark.** `playground/bench.html` and `tests/bench_browser.py`; `stats()` gained `uploads`, `uploadBytes`, `flowingMs`, `flowingPresented`, `flowingRasterMs`, `readMs`, `invalidations` (full ones, by cause), `damages`, `stripPlans` and `attached`.
- [x] **Flowing-lens performance.** Done 2026-11-29: scroll-independent keys, phased frames, a shared display list and damage tracking. With 48 panels, scrolling went from about 2,700 flowing draws in 5 s to 18; a live counter repaints about 2.6 sheets per change instead of every lens. Zero-copy presentation was tried and reverted (no measurable gain, and Chromium can't read such a canvas back). On the iPhone (bench, 48 panels, one column at 440 × 796 @3): scrolling went from 75.6 to 9.4 ms/s of flowing main thread and 18.4 to 2.6 ms/s of fixed tiles; a live counter from 85.3 to 15.2 ms/s flowing with scene reads 24.4 to 7.6 ms/s.
- [x] **Fixed-bar tile churn on iOS.** Diagnosed from the device trace (prefetch window swinging with stale-read speed spikes) and fixed with a steadier, ratcheting window. Confirmed on the iPhone: a 5 s scroll paints 37 tiles first and 1 again (was 35 and 259); fixed-tile main thread 2.6 ms/s (was 11–18), uploads 60 MB (was 333). Headless can't reproduce the churn (WebKit there reports fractional offsets, so nothing pumps tiles during stale streaks).
- [ ] **Lens attach and dispose invalidate the whole scene.** They could damage only the host's box. Not worth it at page load (48 attaches coalesce into one catch-up: 2–3 scene reads, ready in 144 ms headless), but it may matter for lenses mounted one at a time after load (route changes, lists); measure that first.
- [x] **Draggable lenses.** Branch `draggable-lenses`: lenses in motion render on the page thread in the frame that moved them (see Shared-backend lens), and `bindDrag` / `<Glass drag>` move them. Benchmark `mode=drag` (a 200 px magnifier moved every frame): glass on time on 0% of frames before, 99–100% after headless; backdrop repaints 24 → 9 in 5 s. On the iPhone (2026-11-29): on time on 594 of 594 frames at 118.7 fps, 66.9 ms/s of flowing main thread (about 0.56 ms a frame; sheets 2.6 of it). The showcase's flowing card and the sandbox lens are draggable. Compositor-driven content (Web Animations, review item 5) isn't needed while the element itself is what moves.
- [ ] **Cheaper restyle while dragging.** Every move changes the host's `style` attribute, so the placement observer marks the lens `styleDirty` and it re-reads its host style each frame. A move that only changes `translate`/`transform` needn't; measure on the phone (part of the 66.9 ms/s above) before changing it.
- [x] **Scene reader: `background-position` / `background-repeat`.** Done; the showcase's "Patterns" tile checks it.
- [x] **Scene reader: pseudo-elements, box shadows, transforms, filters, `conic-gradient`, URL background images.** Done 2026-11-30 (see Scene reader). Cost: with the bench's `churn` mode (constant re-reads), scene reads went 4.7 → 8.0 ms/s in WebKit and 3.9 → 4.8 in Chromium, mostly pseudo-element style reads; `mutate` barely moved; scrolling reads nothing. Left: in-flow pseudo-elements and generated text, 3D transforms, SVG images.
- [ ] **Glass over glass.** Lenses don't refract each other.
- [x] **`prefers-reduced-transparency`.** Glass turns nearly opaque (engine option `reducedTransparency`). Not yet checked on a device with the setting on.
- [ ] **iOS top bounce.** Invisible to the page; Rida's rubber-band model (coefficient 0.55, spring response 0.4 s) isn't built.
- [ ] **Touch assist in element scrollers.** On an iPhone the touch estimate ran 6.5 px from reads in `?scroller` mode; compare with page mode and tune if it's worse.
- [ ] **Controls on device.** The rebuilt switch, slider and menu were checked in the iOS Simulator only. Confirm feel and frame rate on a phone; the switch still uses pointer events, while Rida gives it a native scroll controller.
- [x] **Bundlers.** Workers load from webpack (Next dev), Turbopack (`next build --turbopack`, Next 15.5) and Vite 6 builds, in Chromium and WebKit, installed from an `npm pack` tarball. Turbopack dev (`next dev --turbopack`) isn't checked yet.
- [x] **Review simple-liquid-glass.** Done: `docs/simple-liquid-glass-review.md`. The benchmark, flowing-lens performance and draggable-lens items above come from it.
- [ ] **Release.** Choose a license, add one to `packages/oneglass/package.json`, and publish `oneglass` to npm. The package README links images at `../../docs/images/`; check that npm resolves them through `repository.directory`, or switch to absolute raw GitHub URLs on `main`.
