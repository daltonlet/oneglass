# OneGlass

Liquid glass for the web: WebGL refraction over live DOM, in step with native scrolling. The library is the [`oneglass`](packages/oneglass) package; its [README](packages/oneglass/README.md) covers installation and the React components. Its TypeScript engine reconstructs a scoped HTML backdrop and samples it through a WebGL 2 lens. The nine missing build-specific filenames in `reference/rida` are relative symlinks to the available counterparts. The library has no runtime imports from those bundles.

| Path | What |
| --- | --- |
| [packages/oneglass](packages/oneglass) | The library: the engine (`oneglass`), React bindings (`oneglass/react`) and control styles (`oneglass/controls.css`). Built with tsup to ESM and types. |
| [apps/site](apps/site) | Next.js demo site on the React bindings, consuming the built package. |
| [playground](playground) | Plain TypeScript demos, served straight from the package source. |
| [tests](tests) | Playwright suites for both. |

## Playgrounds

Install with `npm install` at the root (npm workspaces).

| Playground | Command | Address |
| --- | --- | --- |
| Plain TypeScript | `npm run playground` | [127.0.0.1:4173](http://127.0.0.1:4173) |
| React and Next.js | `npm run dev` (builds the package, then watches it and runs the site) | [localhost:4174](http://localhost:4174) |

In the site, [/showcase](http://localhost:4174/showcase) demonstrates every React component and hook with its code and a material lab, and [/sandbox](http://localhost:4174/sandbox) is a single short file ([apps/site/app/sandbox/page.tsx](apps/site/app/sandbox/page.tsx)) to edit while it runs.

`npm run build` builds the package and the site; `npm run typecheck` checks all three. If your shell sets `NODE_ENV=development`, run the site's production build with `NODE_ENV=production`, or Next.js fails while prerendering its error pages.

The main fixture is a fixed glass pill spanning the viewport, 12 CSS pixels from its top and sides, over a long document. The document includes type, a spectrum field with vertical rules, ruled and gradient plates, cards, an essay, and colour swatches. Scroll them through the rims of the pill. **Alignment view** shows the reconstructed body at its sampled coordinates. The **Plates** and **Register** links exercise anchor navigation. Both pages deliver the underlying content in the initial HTML so the browser can restore a deep scroll position on reload.

The **Glass** panel adjusts the material and the scroll lead on the running page; see [calibrating on a device](docs/fixed-navbar-audit.md#calibrating-on-a-device). URL options: `?latency=` sets the lead in milliseconds, `?prediction=off` shows raw readings, `?worker=off` exercises direct main-thread WebGL, and `?tuner=off` hides the panel. The draggable lenses, nested scroller, and interactive controls remain available in the [vanilla studies](http://127.0.0.1:4173/playground/studies.html) and [React studies](http://localhost:4174/studies). The [Safari navbar audit](docs/fixed-navbar-audit.md) records the measurements and remaining limits.

## TypeScript API

```ts
import { createGlassEngine, presets } from "oneglass";

const engine = createGlassEngine();
const scene = engine.createScene({ root: document.body });
const lens = scene.attachLens(document.querySelector("header")!, {
  ...presets.studio.material, radius: 999,
});

lens.update({ inspection: true });
engine.tune({ scrollLatency: 20 });
engine.dispose();
```

`createGlassEngine` accepts `worker` (default `true`), `scrollPrediction` (default `true`), `scrollLatency` (milliseconds of predicted lead, default `0`), `textureBudget` (bytes for the fixed lens's resident tiles, default 48 MB), `maxOutputScale` (highest canvas pixels per CSS pixel for fixed lenses, default `3`), `scrollKeepalive` (default `true`: while a fixed lens exists, a scroll-driven CSS animation keeps iOS Safari delivering fresh scroll offsets during toolbar transitions), `touchAssist` (default `true`: while one finger drags the page, moves fixed lenses' backdrops with the finger between stale scroll reads), `momentumAssist` (default `true`: after a touch release, carries the backdrop one frame on at the latest read speed when a scroll read is stale), `subpixelScroll` (default `true`: during slow scrolling, recovers fixed lenses' backdrop position between WebKit's whole-pixel `scrollY` reads, within half a pixel), `displayBoost` (default `true`: on iOS, from each touch until the page stops scrolling, keeps ProMotion at full rate so the glass gets a fresh scroll offset every frame), and `transitionScale` (default `false`; a number sets the canvas pixels per CSS pixel for fixed lenses while an iOS toolbar transition moves the viewport or the lens). `engine.stats()` reports:
- scene reads and text measurements;
- tiles painted, and main-thread paint milliseconds;
- draws across all lenses (`presented`), which can exceed the display rate several times over;
- frames starved of tiles;
- the current scroll lead.

After `engine.measureFrames(true)`, `stats().lenses` also gives each fixed lens's frame counts, which never exceed the display rate:
- draws;
- display refreshes in which the glass moved;
- refreshes skipped during motion.

The tuner and the tab bar demo's `?debug` overlay turn measuring on.

A scene's root can be an element scroller instead of the page: `engine.createScene({ root: scroller })`. Fixed lenses (a `position: fixed` host, or `attachLens(host, material, { fixed: true })` for a lens that stays put beside the scroller) then follow its `scrollTop` with the same sampling, assists and rubber-band handling as the page. On iOS, Safari reports an element's offset on more frames than the document's. See [Element scrollers](docs/fixed-navbar-audit.md#element-scrollers); the tab bar demo's `?scroller` flag tries it.

### Materials and presets

Every visual parameter, with its default, a comfortable control range and the renderer's hard limit, is listed in `parameters` from [material.ts](packages/oneglass/src/material.ts). The fixture's **Glass** panel is generated from that table. Each slider covers the comfortable range, and the number field beside it accepts anything up to the limit.

| Group | Parameters |
| --- | --- |
| Shape | `radius`, `bevel` (rim width), `curvature` (falloff exponent of the bend across the bevel) |
| Refraction | `refraction` (negative bends inward into a rolled lip, positive outward), `magnify`, `dispersion` |
| Frost | `blur` (Gaussian σ), `frostGamma` |
| Tone | `lift`, `gain`, `curve` (L′ = lift + gain·L − curve·L², chroma kept), `saturation`, `tint`, `tintColor` |
| Light | `lightAngle`, `specular`, `specularWidth`, `specularPower`, `glint`, `sheen`, `sheenDepth`, `glow`, `glowSpread`, `rimLine`, `rimLineWidth`, `innerShadow`, `innerShadowWidth`, `adaptive` |

`presets` names eleven glass types: `liquid` and `liquidDark` (Rida's fits of iOS regular glass), `clear`, `magnifier` (his lifted tab lens), `aaveSwitch` and `aaveDome` (from the Aave port in this repository), `studio` (the fixture's default), `frosted`, `smoked`, `bubble`, and `crystal`. Spread one into a material and override what you need; presets leave `radius` to the element. The fixture accepts `?preset=liquid` and so on.

```ts
scene.attachLens(navbar, { ...presets.liquid.material, radius: 999, blur: 6 });
```

The fixed lens's host carries `data-glass="pending"` until its first frame and `data-glass="live"` afterwards. Style the pending state with a CSS fallback:

```css
.nav:not([data-glass="live"]) { backdrop-filter: blur(18px); background: rgb(250 249 244 / 0.7); }
```

A document scene can use `document.body`, `document.documentElement`, `document`, or the default root. Give the lens host a CSS size and position. Every viewport-fixed document lens gets its own visible canvas, worker, WebGL context, and resident tiles; the fixed lenses in a scene share one display list, so a content change is read once. `textureBudget` applies to each fixed lens. The remaining lenses share a renderer. A scroll panel can serve as a separate scene root, with its lens inside the panel or positioned beside it.

Use `data-glass-exclude` to omit foreground content from the reconstructed scene. Call `lens.invalidate()` for application-driven motion without a DOM mutation and `scene.invalidate()` for an unobserved change to source styling. Register an origin-clean canvas or video with `scene.registerSource(element)`. Call the returned handle’s `invalidate()` after drawing to a canvas. Video sources use video-frame callbacks where available.

### Tab bar

`createTabBar(scene, host, { items, onChange })` turns a fixed element into a glass tab bar after Rida's: the bar is the engine's fixed document lens, the selected tab sits on a platter, and pressing lifts a magnifying lens that refracts the rendered bar, platter, and icons. Dragging slides the lens between tabs and snaps to the nearest on release. Touch drags scroll a transparent native scroll-snap controller over the bar, as in Rida's demo. The browser then supplies momentum, snapping, and offsets at the display's rate, which pointer events do not in WebKit. The lens is driven from the same phase-locked sampler as the navbar, and `refreshBoost` keeps a ProMotion display above 60 Hz while the bar animates. A mouse uses pointer events, and a horizontal trackpad scroll also moves the lens. The tabs remain buttons with tab semantics, arrow-key, Home, and End navigation, and they show their own icons until the glass presents. Icons come from `tabIcons` or any 24 × 24 SVG path. The demo is at [playground/tabbar.html](http://127.0.0.1:4173/playground/tabbar.html).

```ts
const bar = createTabBar(scene, document.querySelector('nav')!, {
  label: 'Sections',
  items: [{ label: 'Home', icon: 'home' }, { label: 'Messages', icon: 'messages' }],
  selectedInk: '#0a6cff',
  onChange: (index) => show(index),
});
```

Underneath, `attachLens(host, material, { overflow })` lets a fixed lens's canvas extend beyond its element, and that lens's `layers()` and `glyphs()` draw a platter, a two-channel glyph texture (red for outline glyphs, green for filled), and a refracting lens over the glass. The tab bar's host must be viewport-fixed; it can share an engine with other fixed lenses, like the demo's glass title bar.

`bindSwitch` and `bindSlider` in [controls.ts](packages/oneglass/src/controls.ts) accept `{ lens, rest, held, grow, lift }` as a fifth or fourth argument. A held thumb lifts, grows, and clears from an opaque `thumbRest` material into the magnifying `thumbHeld` lens, squashing with speed. The motion primitives behind this are exported for other controls: `Spring`, `liftMachine`, `deform`, `rubberBand`, `animator`, and `mixMaterial`. [Glass components](docs/glass-components.md) records Rida's and Aave's control mechanics and what remains for the tab bar.

The React bindings are documented in the [package README](packages/oneglass/README.md#react). They render plain markup on the server and attach glass after hydration, keep one engine across client-side navigations, and follow an element scroller through `GlassScroller`.

## Current fidelity

The scene reader paints visible text runs at browser-measured coordinates, flat fills, linear, radial, and repeating gradients, per-corner elliptical radii (percentages included), rounded backgrounds and borders, axis-aligned tiled stripe patterns, images, and registered canvas and video sources. Text is measured lazily, when a tile that contains it is first painted. For the fixed navbar, the worker keeps a ring of 128 CSS pixel document tiles in one texture and draws directly into the transferred visible canvas. Ordinary scrolling sends position updates only. The page paints tiles ahead of the direction of travel, one at a time, and replaces stale tiles in place after a content change. Main-thread WebGL uses the same shader if the worker is unavailable. Glass parameters are described under [Materials and presets](#materials-and-presets). `blur` is a Gaussian standard deviation in CSS pixels, applied as a separable two-pass blur after Rida's frost passes.

The current reader approximates document paint order and text shaping. Full stacking contexts, pseudo-elements, box shadows, conic gradients and filters, transformed coordinate systems, and refraction of other glass surfaces remain fidelity gaps. The reference uses more extensive glyph, texture, and damage management. The current controls implement the core interactions and still need visual and motion comparison with a running original.

## Browser verification

With both playgrounds running and Python Playwright installed with its browsers, run the navbar pixel checks and the shared-engine regression suite.

```bash
python tests/navbar_browser.py --url 'http://127.0.0.1:4173/?tuner=off' --motion
python tests/compositor_browser.py
python tests/tabbar_browser.py
python tests/tabbar_browser.py --url 'http://127.0.0.1:4173/playground/tabbar.html?tuner=off&scroller'
python tests/site_browser.py
```

On a Mac with Safari Remote Automation already enabled, `python tests/navbar_browser.py --url 'http://127.0.0.1:4173/?tuner=off' --browsers safari --motion` runs the same fixture in installed Safari using its WebDriver. The suite compares actual glass and body pixels, checks the static optics, exercises a distant jump and real reloads, and reports positional error during native smooth scrolling. In Safari, WebDriver screenshots do not capture a coherent compositor frame, so treat that last figure as unreliable there ([details](docs/fixed-navbar-audit.md#measurements)).

## Reference files

`reference/` keeps the original minified Aave Glass chunks and Rida's demo sources for comparison. Nothing imports them.
