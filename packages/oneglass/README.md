# oneglass

Liquid glass for the web. OneGlass reads the page under a glass element straight from the DOM, rebuilds it as texture tiles, and refracts it through a WebGL 2 lens: a rolled rim, frost, colour fringes and light. Glass that stays put while the page scrolls (navbars, tab bars) follows native scrolling on the display's schedule, including iOS Safari's momentum, toolbar transitions and rubber-band overscroll.

- **Real content, no copies.** Glass reads text, gradients, borders, radii and images from the DOM, and canvas and video you register. There is nothing to duplicate or register for ordinary content.
- **React first.** Server-rendered markup, glass attached after hydration. Works with Next.js server components, static rendering and client-side routing.
- **Fast.** Rendering runs in a worker on its own canvas where the browser allows it, and falls back to the main thread.

```bash
npm install oneglass
```

**Try it:** the demo site in this repository has a [showcase](../../apps/site/app/showcase) of every component and hook with its code, and a one-file [sandbox](../../apps/site/app/sandbox/page.tsx) to edit while it runs (`npm run dev` at the repository root, then open `localhost:4174/showcase` or `/sandbox`).

## Contents

- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Components](#components): [`Glass`](#glass), [`GlassProvider`](#glassprovider), [`GlassScroller`](#glassscroller), [`GlassTabBar`](#glasstabbar), [`GlassSwitch`, `GlassSlider`, `GlassMenu`](#controls)
- [Hooks](#hooks): [`useLens`](#uselens), [`useGlassEngine`](#useglassengine), [`useGlassSource`](#useglasssource), [`useGlassScene`](#useglassscene)
- [Materials](#materials): [presets](#presets), [parameters](#parameters)
- [Recipes](#recipes)
- [Without React](#without-react)
- [What the glass can see](#what-the-glass-can-see)
- [Performance](#performance)
- [Troubleshooting](#troubleshooting)

## Quick start

### Next.js (App Router)

Put the provider in the root layout so one engine serves every page and survives client-side navigation:

```tsx
// app/layout.tsx (a server component)
import { GlassProvider } from 'oneglass/react';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <GlassProvider>{children}</GlassProvider>
      </body>
    </html>
  );
}
```

Then make any element glass. `Glass` is a client component, so server components can render it directly:

```tsx
// app/components/navbar.tsx
import { Glass } from 'oneglass/react';

export function Navbar() {
  return (
    <Glass as="header" preset="liquid" material={{ radius: 999 }} className="navbar">
      <a href="/">Home</a>
      <a href="/docs">Docs</a>
    </Glass>
  );
}
```

```css
.navbar {
  position: fixed;
  top: 12px;
  left: 12px;
  right: 12px;
  height: 56px;
  border-radius: 999px; /* match the material's radius */
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 24px;
}
```

That's all: the bar refracts whatever scrolls under it.

### Next.js (Pages Router), Vite, Remix and others

The provider is optional. Without it, glass shares an engine with default options, so you can render `<Glass>` anywhere. With the Pages Router, put `GlassProvider` in `pages/_app.tsx` to set options.

### Controls

`GlassSwitch`, `GlassSlider` and `GlassMenu` need their stylesheet, once, anywhere in the app:

```ts
import 'oneglass/controls.css';
```

## How it works

1. **A lens is an element.** When a `Glass` mounts in the browser, the engine adds a canvas behind its children. Your content stays in the DOM, on top of the glass, and keeps its events, focus and accessibility.
2. **The engine reads the backdrop from the DOM.** It walks the elements under the lens and repaints them (text, backgrounds, borders, images) into texture tiles. A `MutationObserver` and resize observers keep the tiles current, so changing your content just works.
3. **Two kinds of lens.**
   - A **fixed lens** stays put while content scrolls beneath it: a `position: fixed` element, or one you mark with `fixed`. Its tiles cover the scrolling content around it, and it redraws on the display's schedule from a scroll position it samples twice a frame, so it keeps up with native and momentum scrolling.
   - Any other lens moves with the content (a card, a button, a control's thumb). It redraws when it, or what is under it, changes, and only while it is on screen.
4. **Scrollers.** Glass follows the page by default. Inside a [`GlassScroller`](#glassscroller), or with a `scroller` ref, it follows that element instead.
5. **One engine.** Every lens in a provider shares one engine, WebGL context and worker. The engine starts with the first lens and stops a moment after the last one unmounts, so a navigation that swaps one page's lenses for the next keeps its tiles.

## Components

### `Glass`

An element with glass behind its content. It renders exactly the element you ask for, with your props, on the server and in the browser.

```tsx
<Glass as="button" preset="frosted" material={{ radius: 999 }} className="pill" onClick={save}>
  Save
</Glass>
```

| Prop | Type | |
| --- | --- | --- |
| `as` | element type | The element to render. Default `div`. Any intrinsic element (`header`, `nav`, `button`, `li`…). |
| `preset` | `string` | A key of [`presets`](#presets): the starting material. |
| `material` | `GlassMaterial` | [Parameters](#parameters) to set, over the preset if there is one. Changes apply in place; there is no need to memoize the object. |
| `fixed` | `boolean` | Draw as a fixed lens. Detected for `position: fixed` elements; set it for a lens positioned beside a scroller (for example inside a fixed frame). |
| `overflow` | `number` | CSS pixels the glass may extend past the element (fixed lenses), for effects that lift out of it. |
| `scroller` | `RefObject<HTMLElement>` | Follow this scroll container instead of the nearest `GlassScroller` or the page. |
| `lensRef` | ref or `(lens) => void` | Receives the [`Lens`](#the-lens-handle) while it is attached, and `null` after. |
| `ref` | ref | The rendered element. |
| …rest | | Passed to the element: `className`, `style`, `id`, event handlers, `aria-*`, children. |

Notes:
- Set `radius` in the material to match the element's CSS `border-radius`: the glass takes its shape from the material. Use `999` for pills and circles.
- Put content you don't want refracted by other glass, or that shouldn't appear in it, under an element with `data-glass-exclude`.

### `GlassProvider`

Sets engine options for the glass inside it. Optional; put it in a root layout. Options are read when the engine starts (with the first lens).

```tsx
<GlassProvider maxOutputScale={2} worker>
  {children}
</GlassProvider>
```

| Option | Default | |
| --- | --- | --- |
| `worker` | `true` | Render in a worker through a transferred canvas when the browser supports it. |
| `maxOutputScale` | `3` | Highest canvas pixels per CSS pixel for fixed lenses. `2` draws 44% of the pixels on a 3× phone, which suits frosted glass. |
| `textureBudget` | 48 MB | Byte ceiling for a fixed lens's resident tiles. Lower it on memory-constrained devices. |
| `scrollPrediction` | `true` | Extrapolate the sampled scroll offset for fixed lenses. |
| `scrollLatency` | `0` | Milliseconds of predicted lead. Raise only after checking on the target device. |
| `scrollKeepalive` | `true` | Keep iOS Safari delivering fresh scroll offsets during toolbar transitions. |
| `displayBoost` | `true` | Keep ProMotion at full rate on iOS while the page scrolls under fixed glass. |
| `subpixelScroll` | `true` | Recover positions between WebKit's whole-pixel scroll reads during slow scrolls. |
| `touchAssist` | `true` | Move fixed glass with the finger between stale scroll reads during drags. |
| `momentumAssist` | `true` | Carry fixed glass on at the latest speed when a read is stale after release. |
| `transitionScale` | `false` | A lower output scale to use while an iOS toolbar transition moves the viewport. |

### `GlassScroller`

A scroll container for glass to follow, for app shells that scroll content in an element rather than the page. On iOS, Safari reports an element's scroll offset to the page on more frames than the document's (about 103 against 77 positions a second on an iPhone 17 Pro Max), so fixed glass over it moves more smoothly.

```tsx
<GlassProvider>
  <GlassScroller as="main" className="app-scroll">
    {children}
  </GlassScroller>
  <GlassTabBar className="tab-bar" items={tabs} selected={tab} onChange={setTab} />
</GlassProvider>
```

```css
.app-scroll { position: fixed; inset: 0; overflow-y: auto; overscroll-behavior: contain; }
```

| Prop | Default | |
| --- | --- | --- |
| `as` | `div` | The element to render. |
| `primary` | `true` | Every lens in the provider follows this scroller, not only those inside it. Set `false` for a panel whose glass lives inside it. |
| …rest | | Passed to the element. Give it a size and `overflow: auto`. |

Trade-offs on iOS Safari: it doesn't draw a full-screen fixed element beneath its floating toolbar, and it doesn't minimise the toolbars while an element scrolls. Keep page scrolling unless your app is already an app shell.

### `GlassTabBar`

A floating tab bar with a glass platter that lifts and follows the finger between tabs, after iOS 26.

```tsx
const [tab, setTab] = useState(0);

<GlassTabBar
  className="tab-bar"
  label="Sections"
  items={[
    { label: 'Home', icon: 'home' },
    { label: 'Search', icon: 'search' },
    { label: 'Profile', icon: 'person' },
  ]}
  selected={tab}
  onChange={setTab}
  selectedInk="#0a6cff"
/>
```

```css
.tab-bar { position: fixed; left: 12px; right: 12px; bottom: 24px; height: 66px; }
```

| Prop | | |
| --- | --- | --- |
| `items` | `{ label, icon }[]` | `icon` is a name from `tabIcons` (`home`, `messages`, `bell`, `person`, `layers`, `search`) or any 24 × 24 SVG path, drawn stroked and filled when selected. |
| `selected`, `onChange` | `number`, `(index) => void` | Controlled with both; otherwise the bar keeps its own selection. |
| `label` | `string` | Accessible name of the tab list. |
| `material` | `GlassMaterial` | The bar's glass. Defaults to Rida's light iOS fit. |
| `lens` | `GlassMaterial` | The lifted platter's glass. Defaults to a magnifier. |
| `ink`, `selectedInk` | CSS colors | Glyph and label colors. |
| `pill` | CSS color | The resting selection platter. |
| `overflow` | `number` | Room around the bar for the platter to rise into. |
| `id`, `className`, `style`, `scroller` | | As on `Glass`. |

Items, colors and materials are read when the bar mounts; change its `key` to rebuild it with new ones.

### Controls

Sized after Rida's iOS 26 controls. All three need `oneglass/controls.css`, imported once.

```tsx
import 'oneglass/controls.css';
import { GlassMenu, GlassSlider, GlassSwitch } from 'oneglass/react';

const [on, setOn] = useState(true);
const [volume, setVolume] = useState(40);

<GlassSwitch label="Notifications" checked={on} onChange={setOn} />
<GlassSlider label="Volume" value={volume} onChange={setVolume} />
<GlassMenu
  label="Sort"
  items={[
    { label: 'Newest', onSelect: () => sortBy('new') },
    { label: 'Oldest', onSelect: () => sortBy('old') },
    { label: 'Help', href: '/help', separator: true },
  ]}
/>
```

**`GlassSwitch`**: a 64 × 28 capsule whose 37 × 24 white thumb (2 px from the ends) grows to 59 × 39.3 while held, clearing into a magnifying lens, and squashes with speed. Tap, drag across, or use Space and Enter. A `role="switch"` button with a 10 px larger hit area.

| Prop | | |
| --- | --- | --- |
| `label` | `string` | Accessible name (the switch shows no text). |
| `checked`, `onChange` | `boolean`, `(checked) => void` | Controlled with both; otherwise use `defaultChecked` (default `false`). |
| `id`, `className`, `disabled` | | |

**`GlassSlider`**: a native `input type="range"` (so keyboard and assistive technology behave as usual) with a 6 px groove, an accent fill and the switch's thumb. Keyboard changes glide; a held thumb follows the finger and rubber-bands past the ends. It is 200 px wide unless `className` sizes it.

| Prop | | |
| --- | --- | --- |
| `label` | `string` | Accessible name. |
| `value`, `onChange` | `number`, `(value) => void` | Controlled with both; otherwise use `defaultValue` (default `50`). |
| `min`, `max`, `step` | `number` | Defaults `0`, `100`, `1`. |
| `id`, `className`, `disabled` | | |

**`GlassMenu`**: a 48 px glass capsule that opens a 264 px glass panel (32 px corners, 42 px rows, highlight pill) growing from the button, after iOS 26's contents menu. The panel opens in the browser's top layer (the `popover` attribute), so a container with `overflow: hidden` can't clip it, and it stays beside the button as the page scrolls. Click to toggle, or press and drag to an item and release to pick it; arrow keys, Home and End move between items; Escape closes.

| Prop | | |
| --- | --- | --- |
| `label` | `ReactNode` | The button's content. Pass `aria-label` too when it isn't plain text. |
| `items` | `GlassMenuItem[]` | `{ label, href?, onSelect?, separator? }`: a link with `href`, an action with `onSelect`; `separator` draws a line above it. |
| `onOpenChange` | `(open) => void` | |
| `preset`, `material` | | Glass for button and panel. Default `liquid`; use `liquidDark` on dark pages. |
| `className` | | |

**Light and dark.** Control colours use CSS `light-dark()`, so they follow the page's `color-scheme`. Set `color-scheme: light dark` on `:root` to follow the system, or `light` / `dark` to force one. To restyle, set these custom properties anywhere above the controls:

| Property | Default (light / dark) |
| --- | --- |
| `--lg-switch-off` | `rgb(197 197 199)` / `rgb(90 90 94)` |
| `--lg-switch-on` | `rgb(52 199 89)` / `rgb(48 209 88)` |
| `--lg-thumb` | `#fff` |
| `--lg-accent` | `rgb(0 136 255)` / `rgb(0 145 255)` (slider fill, focus rings) |
| `--lg-slider-track` | `rgb(120 120 128 / 0.2)` / `rgb(235 235 245 / 0.2)` |
| `--lg-ink` | menu text |
| `--lg-highlight` | menu row highlight |
| `--lg-menu-width` | `264px` |

## Hooks

### `useLens`

Glass on an element you render yourself, for when `Glass` can't wrap it (a third-party component that forwards a ref, for example).

```tsx
function Card({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLens(ref, { preset: 'frosted', material: { radius: 24 } });
  return <div ref={ref} className="card">{children}</div>;
}
```

`useLens(ref, config, lensRef?)` takes the same `preset`, `material`, `fixed`, `overflow` and `scroller` as `Glass`, and returns a ref to the [lens](#the-lens-handle).

### `useGlassEngine`

The engine once it is running in the browser (`null` before, and on the server): for statistics, run-time tuning and frame measurement.

```tsx
const engine = useGlassEngine();
useEffect(() => {
  if (!engine) return;
  const timer = setInterval(() => console.log(engine.stats()), 1000);
  return () => clearInterval(timer);
}, [engine]);
```

- `engine.stats()`: renderer (`worker`, `main` or `unavailable`), frames presented, scene reads, tiles painted and more.
- `engine.tune({ scrollLatency, scrollPrediction, maxOutputScale, transitionScale })`: adjust at run time.
- `engine.measureFrames(true)`: per-lens frame counts in `stats().lenses`.

### `useGlassSource`

Glass draws a `<canvas>` or `<video>` only once it is registered, because it can't otherwise tell when their pixels change. Register one with this hook. A video's frames are then followed on their own; for a canvas, call the returned function after drawing.

```tsx
const canvas = useRef<HTMLCanvasElement>(null);
const changed = useGlassSource(canvas);

useEffect(() => {
  let frame = requestAnimationFrame(function draw(t) {
    paint(canvas.current!.getContext('2d')!, t);
    changed();
    frame = requestAnimationFrame(draw);
  });
  return () => cancelAnimationFrame(frame);
}, [changed]);

return <canvas ref={canvas} width={800} height={300} />;
```

### `useGlassScene`

The scene (the engine's view of one scroller) for lower-level work with the [engine API](#without-react): `scene.attachLens(element, material, options)`, `scene.registerSource(element)`, `scene.invalidate()`. Takes an optional scroller ref.

### The lens handle

`lensRef`, `useLens` and `attachLens` give a `Lens`:

| Method | |
| --- | --- |
| `update(material)` | Merge parameters into the material. `Glass` does this for you when its `material` prop changes. |
| `invalidate()` | Re-measure the element, after moving it in a way observers can't see (a CSS animation, for example). |
| `dispose()` | Detach. Components do this on unmount. |

## Materials

A material is a plain object of numbers (plus `tintColor` and `inspection`). Start from a preset and override what you need:

```tsx
<Glass preset="liquid" material={{ radius: 999, blur: 6, tint: 0.2, tintColor: '#ffd6e8' }} />
```

Presets are tuned for controls 40–70 CSS pixels tall. For larger glass, scale `bevel` and `refraction` up with it: a 200 px lens looks right with a bevel around 30 and refraction around −25.

### Presets

| Key | Name | |
| --- | --- | --- |
| `liquid` | Liquid · light | Rida's fit of iOS regular glass in light mode: inward rolled rim, frost σ10, milky tone. Legible over anything; a good default for bars. |
| `liquidDark` | Liquid · dark | The dark-mode fit, for dark interfaces. |
| `clear` | Clear | Untinted and unfrosted, with a light inward rim and slight aberration. |
| `magnifier` | Magnifier | 1.107× magnification with a wide bevel that hugs the rim. |
| `aaveSwitch` | Aave · rolled rim | A strong fold confined to a thin rim, full chroma, corner glow. |
| `aaveDome` | Aave · dome | A gentle dome with a thin bright border and a faint corner glow. |
| `studio` | Studio | Content bends into the rim before it arrives; light frost and a white veil. |
| `frosted` | Frosted | Heavy satin frost with a lifted, saturated body. |
| `smoked` | Smoked | Dark tinted glass for light text. |
| `bubble` | Bubble | A soap-bubble lens: outward bend, 1.2× magnification, strong fringe. |
| `crystal` | Crystal | Thick cut crystal: a deep inward fold, wide dispersion and a corner glow. |

`presets` is exported from `oneglass` with each preset's `label`, `description` and `material`. The names are typed: `PresetName` is the union of keys, `presetNames` lists them, and `isPresetName(value)` checks a string (from a URL, say) before you use it:

```ts
import { isPresetName, type PresetName } from 'oneglass';

const requested = new URLSearchParams(location.search).get('glass');
const preset: PresetName = isPresetName(requested) ? requested : 'liquid';
```

Every `GlassMaterial` field carries JSDoc with what it does, its default and its range, so your editor shows it on hover and in completions.

### Parameters

Defaults apply where neither the preset nor your material sets a value. Ranges are comfortable control ranges; the renderer accepts wider values. `parameters` (exported from `oneglass`) lists every one with its range, step and unit, for building your own controls.

| Parameter | Default | Range | |
| --- | --- | --- | --- |
| **Shape** | | | |
| `radius` | 24 px | 0 – 200 | Corner radius. A value above half the short side makes a pill or circle. |
| `bevel` | 0 px | 0 – 120 | Width of the curved rim. Zero follows the corner radius. |
| `curvature` | 2.5 | 0.5 – 12 | Falloff of the bend across the bevel: 1 is linear, 2.5 is Apple's bar, 8 hugs the edge. |
| **Refraction** | | | |
| `refraction` | 11 px | −80 – 120 | Largest displacement at the rim. Negative samples inward, magnifying the edge into a rolled lip. Positive samples outward, drawing content in before it arrives. |
| `magnify` | 1 | 0.5 – 2 | Scale of the backdrop seen through the face; above 1 magnifies. |
| `magnifyY` | 0 | 0 – 2 | Vertical magnification when it differs; 0 follows `magnify`. |
| `dispersion` | 0.9 px | 0 – 24 | Separation of red and blue along the rim at full refraction. |
| **Frost** | | | |
| `blur` | 1.4 px | 0 – 40 | Gaussian frost, as a standard deviation. |
| `frostGamma` | 2.2 | 0.5 – 3 | Gamma the frost averages in: 2.2 is linear light; lower favours dark detail. |
| **Tone** | | | |
| `lift` | 0 | −0.5 – 1 | Tone curve on luminance, keeping chroma: L′ = lift + gain·L − curve·L². |
| `gain` | 1 | 0 – 2 | The tone curve's linear term. |
| `curve` | 0 | −1 – 1 | The tone curve's squared term. |
| `saturation` | 1.08 | 0 – 3 | Colour saturation; 1 leaves it unchanged. |
| `tint` | 0.08 | 0 – 1 | Mix toward `tintColor` after the tone curve. |
| `tintColor` | `#ffffff` | any CSS color | The tint's colour. |
| **Light** | | | |
| `lightAngle` | 0° | −180 – 180 | Direction the light comes from, clockwise from the top. |
| `specular` | 0.35 | 0 – 2 | Gleam of the rolled edge facing the light. |
| `specularWidth` | 1.2 px | 0.2 – 12 | Width of the edge that gleams. |
| `specularPower` | 3 | 0.5 – 12 | Angular falloff of the gleam; higher concentrates it where the rim faces the light. |
| `glint` | 0.5 | 0 – 1.5 | Gleam on the opposite rim, as a share of `specular`. |
| `sheen` | 0.06 | 0 – 0.6 | Screen-blended sheen along both lit arcs. |
| `sheenDepth` | 6 px | 0.5 – 40 | How far the sheen reaches in from the rim. |
| `glow` | 0 | 0 – 1 | Broad highlight on the corners along the light axis. |
| `glowSpread` | 0.5 | 0.05 – 1 | How wide the glow spreads. |
| `rimLine` | 0 | 0 – 1 | Thin white line just inside the edge. |
| `rimLineWidth` | 1 px | 0.25 – 6 | Width of the rim line. |
| `innerShadow` | 0 | 0 – 1 | Darkening of the rim facing away from the light. |
| `innerShadowWidth` | 8 px | 1 – 48 | Width of the inner shadow. |
| `adaptive` | 0 | 0 – 1 | Highlights darken instead of lighten over bright backdrops, for legibility on white. |
| **Debugging** | | | |
| `inspection` | `false` | | Draw the reconstructed backdrop without optics, to check that the glass lines up with the page. |

`mixMaterial(a, b, t)` interpolates two materials, for animating between them.

## Recipes

### A glass card that reacts to hover

Material changes apply in place, so state can drive them:

```tsx
function HoverCard({ children }: { children: React.ReactNode }) {
  const [hover, setHover] = useState(false);
  return (
    <Glass
      preset="clear"
      material={{ radius: 24, refraction: hover ? -28 : -12, magnify: hover ? 1.06 : 1 }}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className="card"
    >
      {children}
    </Glass>
  );
}
```

### Light and dark glass

Glass reads whatever is behind it, so most materials work on both. For bars and menus, pick the milky preset for the theme:

```tsx
const dark = useDarkMode(); // your own theme state or media-query hook
<Glass as="header" preset={dark ? 'liquidDark' : 'liquid'} material={{ radius: 999 }} />
```

### A lens over a scroll panel

```tsx
const panel = useRef<HTMLDivElement>(null);

<div className="frame">                      {/* position: relative */}
  <div ref={panel} className="panel">…</div>  {/* overflow: auto */}
  <Glass scroller={panel} preset="clear" material={{ radius: 999 }} className="panel-lens" />
</div>
```

### Glass over video

```tsx
const video = useRef<HTMLVideoElement>(null);
useGlassSource(video); // frames are followed while it plays

<video ref={video} src="/clip.mp4" autoPlay muted loop playsInline />
```

### Checking alignment

`material={{ inspection: true }}` shows exactly what the glass sampled, without optics. If it doesn't line up with the page, see [what the glass can see](#what-the-glass-can-see).

## Without React

```ts
import { createGlassEngine, presets } from 'oneglass';

const engine = createGlassEngine({ maxOutputScale: 2 });
const scene = engine.createScene({ root: document.body }); // or an element scroller
const lens = scene.attachLens(document.querySelector('header')!, { ...presets.liquid.material, radius: 999 });

lens.update({ blur: 6 });
// later
lens.dispose();
engine.dispose();
```

`createTabBar(scene, element, options)`, `bindSwitch`, `bindSlider` and `bindMenu` build the same controls on your own markup.

## What the glass can see

The engine repaints the backdrop from the DOM. It reads:
- text, at the browser's own measured positions;
- solid colours, linear, radial and repeating gradients (with `background-size`);
- borders and per-corner elliptical radii;
- opacity;
- `<img>` images from the same origin (or served with CORS);
- `<video>` and `<canvas>` elements registered with [`useGlassSource`](#useglasssource).

It leaves out:
- pseudo-elements (`::before`, `::after`): use a real element for decoration you want refracted;
- box shadows, CSS transforms on the content behind the glass, filters and `conic-gradient`;
- `background-position` and `background-repeat` on gradient layers: a gradient sized and positioned into a corner is drawn across the whole box. Use a separate element instead;
- background images from URLs, and SVG images;
- other glass: lenses don't refract each other;
- `position: fixed` elements, in the backdrop of a fixed lens.

Turn on `inspection` to check what a lens sees.

## Performance

- Lenses that move with the content draw only while on screen, and only when they or their backdrop change.
- Dragging a lens around (moving it every frame) isn't optimised yet and lags; prefer glass that stays put or moves with the page.
- Fixed lenses keep a ring of tiles around the visible area and redraw only from scroll position. Each fixed lens has its own canvas; a page usually needs one or two.
- Lower `maxOutputScale` (to 2) for frosted glass on 3× phones, and `textureBudget` on memory-constrained devices.
- Glass reads text lazily, as tiles that contain it are first painted. Very long pages read only what comes near the lens.

## Troubleshooting

**The glass is blank or shows the wrong thing.** Turn on `inspection`. Content in pseudo-elements, cross-origin images without CORS, and the other items under [what the glass can see](#what-the-glass-can-see) don't appear.

**The glass shape doesn't match the element.** Set `radius` in the material to the element's `border-radius` (`999` for pills).

**Fixed glass doesn't follow a scroll container.** Wrap the content in `GlassScroller`, or pass `scroller={ref}`. For a lens positioned beside the scroller rather than `position: fixed`, add `fixed`.

**The worker doesn't load.** The engine spawns `new Worker(new URL('./render.worker.js', import.meta.url), { type: 'module' })`. Next.js's webpack build bundles that pattern (tested here); Turbopack and Vite support it too. If your bundler can't, the engine falls back to the main thread; `useGlassEngine()?.stats().backend` tells you which you got.

**`next build` fails prerendering `/404` with "&lt;Html&gt; should not be imported".** Your shell sets `NODE_ENV` to something other than `production`; build with `NODE_ENV=production`.
