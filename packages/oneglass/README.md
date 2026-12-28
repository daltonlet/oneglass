<h1 align="center">OneGlass</h1>

<p align="center"><b>Liquid glass for the web, made from your real DOM.</b></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/daltonlet/oneglass/main/docs/images/hero-dark.jpg" />
    <img alt="Three glass lenses over a heading, gradients and stripes: a clear circular lens refracting the word Glass, a frosted card and a glass pill." src="https://raw.githubusercontent.com/daltonlet/oneglass/main/docs/images/hero-light.jpg" width="820" />
  </picture>
</p>

OneGlass reads the page beneath a glass element straight from the DOM, rebuilds it as texture tiles, and bends it through a WebGL 2 lens: a rolled rim, frost, color fringes and light. Glass that stays put while the page scrolls, like navbars and tab bars, follows native scrolling on the display's own schedule, including iOS Safari's momentum, toolbar transitions and rubber-band overscroll.

- **Real refraction in every browser.** The same glass in Safari, Chrome and Firefox, on iOS first. It isn't an SVG filter in `backdrop-filter`, which only Chromium renders.
- **Your real content.** Text, gradients, borders, corner radii and images come straight from the DOM. There is nothing to duplicate, screenshot or register.
- **Any framework.** A plain TypeScript engine, with first-class React bindings. Server-rendered markup; glass after hydration.
- **Keeps up.** Fixed glass samples the scroll position twice a frame and draws from resident tiles. On iOS it stays in step with ProMotion momentum.
- **Fast by default.** Rendering runs in a worker on its own canvas where the browser allows, and lenses only redraw when something under them changes.
- **Native underneath.** Glass is drawn behind your element, which keeps its events, focus and accessibility. The controls are real buttons and range inputs.

```bash
npm install oneglass
```

> **Status:** pre-release (0.7). The API may still change before 1.0. Upgrading from 0.3? The default glass looks different: see the [changelog](https://github.com/daltonlet/oneglass/blob/main/packages/oneglass/CHANGELOG.md).

## Contents

- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Guides](#guides): [shape](#shape), [light and dark](#light-and-dark), [adapting to the backdrop](#glass-that-adapts-to-its-backdrop), [backdrop tone](#backdrop-tone), [fallbacks and accessibility](#fallbacks-and-accessibility), [scroll containers](#scroll-containers), [canvas and video](#canvas-and-video), [moving glass](#moving-glass), [controls](#controls), [dialogs, sheets and popovers](#dialogs-sheets-and-popovers), [tab bar](#tab-bar), [debugging](#debugging)
- [React API](#react-api)
- [Engine API](#engine-api)
- [Materials](#materials): [presets](#presets), [parameters](#parameters)
- [What the glass can see](#what-the-glass-can-see)
- [Performance](#performance) · [Browser support](#browser-support) · [Troubleshooting](#troubleshooting) · [Credits](#credits) · [License](#license)

## Quick start

### React

```tsx
import { Glass } from 'oneglass/react';

export function Navbar() {
  return (
    <Glass as="nav" className="navbar">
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
  border-radius: 999px; /* the glass takes this shape */
}
```

That's all: the bar refracts whatever scrolls under it, in Apple's regular glass (or `variant="clear"`, a `tint`, or any of [OneGlass's presets](#presets)). `Glass` is a client component that renders plain markup, so server components can render it. Until the glass draws, it's frosted CSS glass at the material's blur, from the first paint, and the frost fades out as the glass fades in (see [fallbacks](#fallbacks-and-accessibility)). One optional extra belongs in a root layout (`app/layout.tsx` with the App Router, `pages/_app.tsx` with the Pages Router):

```tsx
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

`GlassProvider` sets [engine options](#engine-options) and keeps one engine, with its tiles, across client-side navigations. Without it, glass shares a default engine.

### Any framework

The engine needs only an element. This works in Vue, Svelte, Astro, Solid or plain HTML:

```ts
import { createGlassEngine } from 'oneglass';

const engine = createGlassEngine();
const scene = engine.createScene(); // the page; or { root: scrollContainer }
const lens = scene.attachLens(document.querySelector('nav')!); // Apple's regular glass

lens.update({ variant: 'clear', tint: '#0a84ff' }); // change the material in place
lens.dispose(); // when the element goes away
```

The engine adds its fallback styles to the page when it starts. To have them before the script runs, import `oneglass/fallback.css` and mark server-rendered glass with `data-glass="pending"` (and the material's blur as `--glass-blur`, if you like).

**See it running:** `npm run dev` at the repository root serves the demo site at `localhost:4174`. [`/showcase`](https://github.com/daltonlet/oneglass/tree/main/apps/site/app/showcase) shows every component with its code, a material lab and what the glass can and can't see. [`/sandbox`](https://github.com/daltonlet/oneglass/tree/main/apps/site/app/sandbox/page.tsx) is one short file to edit while it runs.

## How it works

1. **Read.** For each lens, the engine walks the elements beneath it: text at the browser's own measured positions, backgrounds, gradients, borders, corner radii and images.
2. **Paint.** It paints them into texture tiles, lazily, as each tile is first needed. A `MutationObserver` and resize observers keep them current; a change repaints only what it touched.
3. **Refract.** A WebGL 2 shader draws the tiles through the lens: rim, frost, tone curve, tint, color fringe and light. The canvas sits behind your element's children, so your content stays on top and interactive.

The engine picks one of two kinds of lens for each element:

| | Fixed | Flowing |
| --- | --- | --- |
| **What** | Glass that stays put while content scrolls beneath it: navbars, tab bars, toolbars. | Everything else: cards, buttons, control thumbs. |
| **Chosen when** | The element, or the header it sits in, is `position: fixed` or `sticky` to the page (with no transformed or filtered ancestor above it), or you pass `fixed`. A glass pill in a sticky navbar is fixed glass. | Otherwise. |
| **Draws** | Every display frame while the page moves, from a scroll position sampled twice a frame, out of a ring of resident tiles. | Only when it, or what's under it, changes, and only while on screen. |
| **Costs** | Its own canvas, worker and tiles. A page usually has one or two. | Shares one renderer with every other flowing lens. |

All lenses in a provider (or engine) share one engine, which starts with the first lens and stops a moment after the last one goes.

## Guides

### Shape

The glass takes its shape from the element's CSS `border-radius`: a `999px` pill gets pill-shaped glass and `50%` a circle, with nothing more to set. Corners can differ, and the glass follows each one. Set `radius` in the material only to give the glass a different shape from the box.

Apple's glasses (`regular`, `clear`, `field`) size themselves to the glass, as iOS does: the rim and its bend grow with the shorter side, up to a 20 px rim, and `regular` turns from a button's glass, with the backdrop faintly legible through it, into a panel's heavier frost between 64 and 136 px. Anything you set yourself stays as you set it. OneGlass's other presets are tuned for controls 40–70 CSS pixels tall; for bigger glass, scale `bevel` and `refraction` up with it: a 200 px lens looks right with a bevel around 30 and refraction around −25.

### Light and dark

`regular` glass turns light or dark with [what's behind it](#glass-that-adapts-to-its-backdrop). `clear`, `field` and `liquid` turn into their dark versions wherever the element's `color-scheme` is dark, and so does `regular` with `scheme="auto"`. Set `color-scheme: light dark` on `:root` to follow the system, or set `light` or `dark` on any element to force it. A page that declares no `color-scheme` is light. The switch happens in place, with no remount, including when a theme toggle changes an attribute or class.

```tsx
<Glass>…</Glass>                                           // regular, follows what's behind it
<Glass scheme="auto">…</Glass>                             // follows color-scheme
<Glass scheme="light" />                                   // always light
<Glass preset="regularDark" />                             // always dark
```

Other presets read whatever is behind them, so they work on either. The tab bar and controls follow the scheme too: the tab bar takes its ink from CSS `color` and its selected tab from `accent-color`, and the controls use `light-dark()`.

### Glass that adapts to its backdrop

On iOS, a bar over a dark photo goes dark, and its labels turn white. `regular` glass, the default, does the same with nothing to set:

```tsx
<Glass as="nav">…</Glass>
```

The glass turns light or dark with what passes beneath it and crossfades between the two, and its text turns with it. There's nothing to mark up and nothing to listen to. It leans to your page's own scheme and ignores a dark stripe passing by, so it changes only when the backdrop really has.

- **Your text color stays yours** until the glass goes against the page's scheme. Then the element's `color` becomes black or white. Text with a color of its own keeps it.
- **To choose the ink,** style the side: `.navbar[data-glass-scheme='dark'] { color: #cfe3ff }`.
- **Everything inside follows,** since the element's `color-scheme` changes too: `light-dark()`, form controls, and other glass.
- **Small glass side by side changes together,** so a row of buttons never splits between light and dark.
- **A strong tint decides for itself:** blue glass gets white text whatever is behind it.

The tab bar and `GlassMenu` do it too. To turn it off, set `scheme="auto"`, and the glass follows the element's `color-scheme`. To turn it on for `clear`, `field` or `liquid`, set `scheme="backdrop"`. From the engine, `scheme` is a field of the material: `attachLens(el, { preset: 'liquid', scheme: 'backdrop' })`.

Two kinds of `regular` glass don't adapt unless you ask with `scheme="backdrop"`:

- **Glass with nothing inside it,** such as a layer placed behind a label. It can't turn text it doesn't hold. When you ask, style the label from the layer: `.layer[data-glass-scheme='dark'] ~ .label { color: white }`.
- **Glass inside other glass,** which takes the outer glass's side.

`clear` glass stays readable in its own way. It keeps to the page's scheme, measures how bright and how busy its backdrop is, and adds only what its text needs: a soft veil where the backdrop comes close to the text's color, and a little frost over fine print. Over a calm photo it stays clear. `scheme="auto"` turns this off too.

### Backdrop tone

To handle the change yourself, `tone` only reports it. The lens measures the backdrop it already samples, on the GPU, and marks its element `data-glass-tone="light"` or `"dark"`, so CSS can follow it:

```tsx
<Glass as="nav" fixed preset="liquid" tone className="navbar">…</Glass>
```

```css
.navbar[data-glass-tone='dark'] { color: white; }
.navbar[data-glass-tone='dark'] .logo { filter: invert(1); }
```

Or handle it in code; `onToneChange` turns `tone` on, is called once when the tone is first measured and then only when it changes, and needn't be memoized:

```tsx
const [tone, setTone] = useState<'light' | 'dark'>('light');
<Glass fixed tone={{ threshold: 0.45 }} onToneChange={({ tone }) => setTone(tone)}>…</Glass>
```

`luminance` is the mean relative luminance under the glass, 0–1 in linear light (WCAG's definition: mid gray `#808080` is about 0.22). The backdrop counts as light from `threshold` up, 0.18 by default, the point where black text starts to contrast better than white; raise it if your glass is tinted dark. A band of 15 % either side keeps a backdrop near the threshold from flickering. The measurement is a small grid read back asynchronously, at most every 150 ms while the glass redraws and once after it stops, from the backdrop before the glass's own tint, so a tone change that restyles the glass can't feed back into it. Changing the tone attribute costs no repaint. From the engine: `attachLens(el, material, { tone: true, onTone })` and `lens.tone()`.

### Apple's glass: `variant`, `tint`, `interactive`

OneGlass speaks SwiftUI's `glassEffect` where it can. Apple has two glasses, and they're the default:

```tsx
<Glass />                                   // .glassEffect(.regular): frosted, for anything with content on it
<Glass variant="clear" />                   // .glassEffect(.clear): for glass over pictures and video
<Glass variant="regular" tint="#0a84ff" />  // .tint(.blue): the color at the glass's own strength
<Glass variant="regular" interactive />     // .interactive(): answers a press
```

`variant` is the same as `preset="regular"` or `"clear"`; `field` (the glass of buttons and text fields) and OneGlass's own looks (`liquid`, `frosted`, `crystal`…) go by `preset`. A color `tint` colors Apple's glass fully, keeping some of the backdrop's light and dark in it; a number still mixes toward `tintColor`.

`interactive` makes glass answer a press as iOS 26 does: it grows a few pixels under a mouse and more under a finger (bouncing back past rest on release), stretches toward a drag and leans after it, lights up where it's touched, and thickens its veil (the material's `pressed` state). Enter and Space press it too. `controls.css` draws the glow; reduced motion keeps the glow and drops the motion; `overscroll-behavior: none` turns off the stretch. The engine takes the same: `scene.attachLens(el, { variant: 'regular' }, { interactive: true })`, or `bindPress(el, { lens })` on any element.

The glass itself is fitted to iOS 27's own, drawn side by side with it over the same pictures ([how, and how close it comes](https://github.com/daltonlet/oneglass/blob/main/docs/apple-glass.md)). The sizes, colors and springs of the controls follow Kelvin Zhang's measurements of iOS 26 in [Glisse](https://glisse.kelvinzhang.com).

iOS also gives regular glass a soft shadow, more of it under panels than under buttons. That part is ordinary CSS, so it's yours to choose: `box-shadow: 0 8px 32px rgb(0 0 0 / 0.11)` matches a 150 px panel's, and a button's is barely there.

### Fallbacks and accessibility

- **Before the first frame, and without WebGL 2**, every lens host carries `data-glass`: `pending` until the glass draws, `live` while it does, `unavailable` where it can't. In every state but `live` it's frosted CSS glass (`backdrop-filter`) at the material's own `blur`, which the lens writes to `--glass-blur` on its element. When the glass first draws, the frost fades out as the glass fades in (0.3 s; none with reduced motion), and the element is marked `data-glass-settled`, after which glass that briefly waits again (fixed glass after a jump) switches at once.

  The engine adds these rules to the page when it starts (engine option `fallback: false` to leave them out). `Glass` also renders them, hoisted into the head on React 19, with `data-glass="pending"` and `--glass-blur` in its server markup, so the frost is there from the first paint, before any script runs. Without React, import `oneglass/fallback.css` for the same. The rules have zero specificity, so yours win. Tune them with `--glass-fallback-blur` (overrides the material's blur), `--glass-fallback-background` and `--glass-fallback-fade`, or write your own:

  ```css
  .navbar:not([data-glass='live']) { backdrop-filter: blur(18px); background: rgb(250 249 244 / 0.7); }
  ```
- **Reduced transparency.** When the system asks for it (`prefers-reduced-transparency: reduce`), glass turns nearly opaque in the scheme's background color, as on iOS. The engine option `reducedTransparency: false` turns this off.
- **Reduced motion.** Controls and the tab bar skip their lift and spring animations.
- **Your markup stays yours.** Glass is drawn on a canvas behind the element's children (`aria-hidden`, `pointer-events: none`). Roles, focus and events are untouched.

### Scroll containers

Glass follows the page by default. For an app shell that scrolls an element instead, wrap it in `GlassScroller`, and every lens in the provider follows that element:

```tsx
<GlassScroller as="main" className="app-scroll">{children}</GlassScroller>
<GlassTabBar className="tab-bar" items={tabs} selected={tab} onChange={setTab} />
```

```css
.app-scroll { position: fixed; inset: 0; overflow-y: auto; overscroll-behavior: contain; }
```

On iOS, Safari reports an element's scroll offset on more frames than the document's (about 103 against 77 positions a second on an iPhone 17 Pro Max), so fixed glass over it moves more smoothly. The trade-offs: Safari doesn't draw a full-screen fixed element beneath its floating toolbar, and doesn't minimize its toolbars while an element scrolls. Keep page scrolling unless your app is already an app shell.

For a lens over one scroll panel, pass the panel's ref, and `fixed`, since it stays put while the panel scrolls beneath it. (Without `fixed` it looks the same, but redraws on the page's own thread as the panel scrolls.)

```tsx
const panel = useRef<HTMLDivElement>(null);

<div className="frame">                      {/* position: relative */}
  <div ref={panel} className="panel">…</div>  {/* overflow: auto */}
  <Glass fixed scroller={panel} preset="clear" className="panel-lens" />
</div>
```

Without React: `engine.createScene({ root: scroller })`, and `attachLens(host, material, { fixed: true })` for a lens positioned beside it.

Glass follows the scroller's rubber band too. Safari reports it; Chrome on macOS stretches a scroller in the compositor where the page can't see it, so the engine reruns Chrome's model from wheel events, for the page and for scroll containers alike. `overscroll-behavior: none` on the scroller (or the page) turns the bounce off, and with it the glass's. The same setting on a draggable element, a tab bar, a switch or a slider turns off their stretch past the ends.

### Canvas and video

Glass finds the `<video>` and `<canvas>` elements under it by itself. A video is followed frame by frame. A canvas doesn't say when it's drawn, so the part of it under glass is checked now and then (after a quarter second, then less often, every two seconds at most, while it stays the same), and followed at up to 30 frames a second while it changes. They have to come from the same origin, or be served with CORS, as for any canvas read. To leave one out, a large video that costs the page frames, say, put `data-glass-exclude` on it in your markup.

Register a canvas yourself when the glass should show a drawing at once, or at more than 30 frames a second, and call the returned function after each one. A WebGL canvas that draws only once and keeps nothing afterwards (`preserveDrawingBuffer: false`) needs that too: by the time glass looks, it's blank.

```tsx
const canvas = useRef<HTMLCanvasElement>(null);
const changed = useGlassSource(canvas);

function draw() {
  paint(canvas.current!.getContext('2d')!);
  changed();
}
```

Without React: `const source = scene.registerSource(canvas)`, then `source.invalidate()` after drawing.

### Moving glass

Glass that moves is drawn in the same frame that moved it, so it never trails its element. Pass `drag` and a pointer, a finger or the arrow keys can move it, kept inside its parent. Past an edge it follows on a rubber band, and when released it glides on with the finger's speed and settles back inside.

```tsx
const [held, setHeld] = useState(false);

<div className="stage">                       {/* the bounds: its parent */}
  <Glass
    variant="clear"
    className="lens"
    tabIndex={0}                              // for the arrow keys
    drag={{ onHold: setHeld }}
    material={{ refraction: held ? -40 : -18 }}
  />
</div>
```

`drag` takes `bounds` (`'parent'`, a ref, or `null`), `momentum` (default `true`), `keyboard` (default `true`), `focusRing` (default `false`: no focus outline; turn it on where keyboard users need to see what they're moving), `onMove(x, y)` and `onHold(held)`. The element moves with the CSS `translate` property, so its own `transform` is left alone; it gets `data-glass-drag="idle"` or `"held"`, and `controls.css` gives it a grab cursor. Moving it any other way works too: a transform, an animation, or layout. The engine notices the move.

Without React: `const drag = bindDrag(element, options)`, with `drag.set(x, y, animate?)`, `drag.x`, `drag.y`, `drag.held` and `drag.dispose()`.

### Controls

Apple's controls, built on the engine. A held thumb lifts into a clear lens that bends the track or labels under it, and squashes with speed; buttons grow and light up under a press; the menu melts out of its button. The switch, slider, segmented control and everything that opens over the page are fitted to iOS 27, with UiUi's springs; buttons, stepper and fields follow Glisse's measurements, and the tab bar follows Rida's. They need their stylesheet once:

```tsx
import 'oneglass/controls.css';
import { GlassButton, GlassMenu, GlassSegmentedControl, GlassSlider, GlassSwitch } from 'oneglass/react';

<GlassSwitch label="Notifications" checked={on} onChange={setOn} />
<GlassSlider label="Volume" value={volume} onChange={setVolume} />
<GlassSegmentedControl label="View" items={['Day', 'Week', 'Month']} value={view} onChange={setView} />
<GlassButton icon={<ShareIcon />}>Share</GlassButton>
<GlassButton variant="filled" loading={saving} onClick={save}>Save</GlassButton>
<GlassButton as={Link} href="/settings">Settings</GlassButton>
<GlassMenu
  label="Sort"
  items={[
    { label: 'Newest', onSelect: () => sortBy('new') },
    { label: 'Help', href: '/help', separator: true },
  ]}
/>
```

A `GlassButton` with an `href` is a link that looks and presses the same. For navigation without a page load, pass your router's link as `as`, as above.

Also `GlassToolbar` (buttons sharing one capsule), `GlassPageControl` (the dots under a set of pages), `GlassStepper` (− and + that repeat while held), `GlassInput` and `GlassSearchField` (an icon, a clear button, a shortcut hint; Escape clears a search), `GlassCheckbox`, `GlassRadioGroup`, `GlassProgress` and `GlassSpinner`.

They work with forms and assistive technology: give a switch, slider, segmented control or stepper a `name` and it submits with its form (the switch keeps a hidden checkbox in step and fires `input` and `change` on it), and both take `aria-describedby`. The menu is a menu button (`role="menu"`, `menuitem`s): arrow keys, Home, End and typeahead move between items, and disabled ones are skipped by the keys and by press-and-drag. Items take an `icon`, a `description`, a `checked` mark, a `heading` above them, and can be `destructive` or `disabled`. A menu can be controlled with `open` and `onOpenChange`, and `side` (`below` or `above`) and `align` say where it prefers to open.

The menu picks its side once, when it opens, and never flips while open. It opens over its button, which melts into it, as on iOS 27; `cover={false}` opens it beside the button. Over a scrolling page the browser carries it along, so scrolling with it open costs no script, and redraws its glass only while it passes over a fixed bar.

```tsx
<form action="/settings">
  <GlassSwitch label="Email me" name="email" defaultChecked />
  <GlassSlider label="Volume" name="volume" defaultValue={40} />
</form>

<GlassMenu
  label="Sort"
  open={open}
  onOpenChange={setOpen}
  items={[
    { label: 'Newest', checked: sort === 'new', onSelect: () => sortBy('new') },
    { label: 'Most viewed', checked: false, disabled: true },
    { label: 'Delete all', destructive: true, separator: true, onSelect: clear },
  ]}
/>
```

Restyle them with custom properties:

| Property | Default (light / dark) |
| --- | --- |
| `--lg-accent` | `rgb(0 136 255)` / `rgb(0 145 255)` (slider fill, filled buttons, checked boxes, progress, focus rings) |
| `--lg-on` | `rgb(52 199 89)` / `rgb(48 209 88)` (a switch that's on; `--lg-switch-on` for one switch) |
| `--lg-switch-off` | `rgb(59 59 66 / 0.3)` / `rgb(235 235 245 / 0.3)` |
| `--lg-destructive` | `rgb(255 56 60)` / `rgb(255 66 69)` |
| `--lg-rail` | `rgb(0 0 0 / 0.1)` / `rgb(255 255 255 / 0.1)` (slider groove, progress track, unchecked boxes) |
| `--lg-thumb`, `--lg-thumb-shadow` | `#fff`, and the shadow under a held thumb |
| `--lg-ink`, `--lg-muted` | text and secondary text |
| `--lg-highlight`, `--lg-separator` | pressed rows and hairlines |
| `--lg-field-outline`, `--lg-field-shade`, `--lg-field-drop` | the drop shadow around control glass, and the outline and side shading it has until the glass is live and draws its own |
| `--lg-menu-width` | `250px` |
| `--lg-dialog-width`, `--lg-sheet-width`, `--lg-action-sheet-width`, `--lg-popover-width` | `320px`, `640px`, `240px`, `320px`; each at most |
| `--lg-panel-radius`, `--lg-sheet-radius` | `34px`, `38px` |
| `--lg-sheet-bottom-radius` | follows the corners of an iPhone's screen where the sheet lies in them, else `--lg-sheet-radius` |
| `--lg-scrim` | `rgb(0 0 0 / 0.2)` / `rgb(0 0 0 / 0.48)` (the page behind a dialog or sheet) |

Without React, `bindSwitch`, `bindSlider`, `bindSegmented`, `bindStepper`, `bindInput`, `bindPress`, `bindToolbar`, `bindPageControl` and `bindMenu` attach the same behavior to your own markup (`playground/controls.html` builds every control this way). `bindSwitch` takes a `field` option (a checkbox, or a getter for one) for forms; `bindMenu` returns `set(open)`, an `open` getter and the `side` it opened on, and skips items that are `disabled`, `aria-disabled="true"` or `hidden`. A panel can hold a search field over its items: set `hidden` on the ones that don't match, and the panel keeps itself above a phone's keyboard (`playground/search.html`).

The menu is built from three primitives, exported for your own selects, listboxes and popovers:

- `anchorPopover(anchor, surface, options)` puts a surface in the top layer beside an anchor. It chooses the side at open and keeps it, places the surface in page coordinates so it scrolls with the page on the compositor (fixed for an anchor in a fixed bar, followed in element scrollers), grows and shrinks it with spring-eased Web Animations, and dismisses on Escape, a press outside, or a tap outside on touch (a swipe still scrolls). That press goes no further, unless `absorb` is `false`.
- `listNavigation(list)` keeps one highlight (`data-active`) following the pointer and focus, with roving focus, arrows, Home, End and typeahead.
- `pressDragSelect(trigger, options)` lets the user press, drag to an item and release to pick it, after a 0.16 s hold on touch.

`springTransform(spring, from, to)` turns any spring into keyframes and a duration for `element.animate()`, moving between two transforms on the compositor in every browser. `springEasing(spring)` gives a CSS `linear()` easing instead, for use in a stylesheet; Safari runs those on the main thread.

### Dialogs, sheets and popovers

Panels that open over the page, sized and timed as iOS 27's. Give one a `trigger` and it opens itself, or control it with `open` and `onOpenChange`:

```tsx
import { GlassActionSheet, GlassButton, GlassDialog, GlassPopover, GlassSelect, GlassSheet } from 'oneglass/react';

<GlassDialog
  trigger={<GlassButton destructive>Delete photo</GlassButton>}
  title="Delete this photo?"
  message="It will be removed from all your devices."
  actions={[
    { label: 'Cancel', role: 'cancel' },
    { label: 'Delete', role: 'destructive', onSelect: remove },
  ]}
/>

<GlassSheet trigger={<GlassButton>Edit</GlassButton>} title="Edit photo" detent="medium">
  …
</GlassSheet>

<GlassActionSheet
  trigger={<GlassButton>Actions</GlassButton>}
  title="Harbor walk"
  actions={[{ label: 'Duplicate', onSelect: duplicate }, { label: 'Delete', role: 'destructive', onSelect: remove }]}
/>

<GlassPopover trigger={<GlassButton>Details</GlassButton>}>Taken in Lisbon</GlassPopover>

<GlassSelect
  label="Size"
  name="size"
  options={[
    { value: 's', label: 'Small', description: '10 × 15 cm' },
    { value: 'm', label: 'Medium', description: '20 × 30 cm' },
  ]}
/>
```

- **They show what they cover.** A panel's glass sees the page and the glass on it, buttons and bars included, and a slider or field inside a panel sits on the panel's own glass.
- **They stay out of your way.** Dialogs and sheets are native `<dialog>`s and the rest use the `popover` attribute, so there's no portal, no z-index and no focus trap to set up. The page behind a dialog is inert, and focus comes back to the trigger.
- **The press that closes one does nothing else,** as in iOS: a tap outside a menu, select, popover or action sheet doesn't also press the button under it. A swipe still scrolls. Pass `absorb={false}` to a menu, select or popover to let the press through.
- **An alert has to be answered** unless you pass `dismissible`; Escape presses its `cancel` action. A sheet closes with a drag down, a press outside or Escape, and its content scrolls first.
- **A sheet fits the phone.** In an app on an iPhone's home screen, or a native app's full-screen web view, a sheet's bottom corners run alongside the screen's, as iOS's own do. Browsers don't say how round a screen is, so OneGlass goes by its size, from a table of every iPhone since the 6s. Android phones and unknown ones keep `--lg-sheet-radius`; set `--lg-sheet-bottom-radius` if you know better.
- **They move on the compositor,** as Web Animations of `transform` and `opacity`, and can be interrupted anywhere. With reduced motion they fade.

Without React, `bindDialog(dialog, { presentation: 'alert' | 'sheet' })`, `bindPopover(button, surface, { cover })` (`cover` opens it over the button, as an action sheet does) and `bindSelect(button, panel, options)` bind your own markup; `playground/panels.html` builds each one.

### Tab bar

A floating tab bar after iOS 26: the selected tab sits on a platter, and pressing lifts a magnifying lens that follows the finger between tabs and snaps on release. On touch devices a transparent native scroll-snap controller drives it, so the browser supplies momentum and display-rate offsets; a mouse and a horizontal trackpad scroll work too. The tabs stay buttons with tab semantics and arrow-key, Home and End navigation.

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
/>
```

```css
.tab-bar {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: 24px;
  height: 66px;
  color: #1d1d1f;         /* glyphs and labels */
  accent-color: #0a6cff;  /* the selected tab */
}
```

Items, colors and materials update in place. Without React: `createTabBar(scene, element, options)` returns a bar with `select(index)`, `update(options)` and `dispose()`.

### Debugging

The debug panel shows what the glass costs on your page while you use it:
- how long after navigation the glass went live;
- the page's frame rate beside the glass's;
- tiles painted and megabytes uploaded each second, and reads of the page;
- every repaint, with the element that caused it.

**Copy** puts the whole history on the clipboard as plain text, ready to paste into an issue.

```tsx
<GlassProvider debug>{children}</GlassProvider> // the whole app
<Glass debug>…</Glass>                          // while this glass is mounted
```

You can also open it without touching code:
- Add `?glass-debug` to the page's URL.
- Run `localStorage.setItem('oneglass-debug', '1')` in the console, then reload.
- Use `window.__oneglass`, which every engine registers on: `__oneglass.debug()` opens the panel on a page that's already running, `__oneglass.report()` returns the report and `__oneglass.debug(false)` closes it.

From the engine, use `createGlassEngine({ debug: true })`, `engine.debug(on)` and `engine.debugReport()`.

The panel sits at the bottom left, outside what the glass reads, and nothing is recorded until it opens. **Latest repaints** is the place to start on a page that feels slow:
- Whole-page repaints, such as a layout change or fonts loading, are in orange.
- Region repaints name the change behind them: a mutation, an image loading, an animation or a scrolling panel.

## React API

`oneglass/react` wraps the engine. Nothing touches `window` or `document` at import or during render, so it is safe in server components, static rendering and streaming.

### `<Glass>`

An element with glass behind its content. It renders exactly the element you ask for, with your props, on the server and in the browser.

```tsx
<Glass as="button" variant="regular" interactive className="pill" onClick={save}>
  Save
</Glass>
```

| Prop | Type | |
| --- | --- | --- |
| `as` | element type | The element to render. Default `div`. Any intrinsic element, or a component that forwards its ref to one. |
| `preset` | `PresetName` | A [preset](#presets) to start from. With no preset or material, Apple's `regular`. |
| `variant` | `'regular'` or `'clear'` | Apple's name for its two glasses, as SwiftUI's `glassEffect`. |
| `tint` | CSS color or number | A color tints the glass at its own strength; a number mixes toward `material.tintColor`. |
| `scheme` | `'auto'`, `'backdrop'`, `'light'`, `'dark'` | Follow the element's `color-scheme`, [follow what's behind the glass](#glass-that-adapts-to-its-backdrop), or pin one. Default: `backdrop` for `regular` glass with content in it, otherwise `auto`. |
| `interactive` | `boolean` or options | Answer a press as iOS glass does ([guide](#apples-glass-variant-tint-interactive)). Options: `grow` (px; default 6 for a mouse, 16 for touch and less on larger glass), `flex` (default `true`). |
| `material` | `GlassMaterial` | [Parameters](#parameters) over the preset. Changes apply in place and the glass springs to them; no need to memoize. |
| `transition` | `boolean` or spring | How material changes reach the glass. Default: a critically damped spring with a 0.35 s response, so a hover or a held state eases in. `false` jumps; `{ response: 0.6 }` sets the pace. |
| `fixed` | `boolean` | Force a fixed lens. Detected for an element in a fixed or sticky header (or fixed itself); set it for a lens positioned beside a scroller. |
| `overflow` | `number` | CSS pixels a fixed lens's glass may extend past the element, for effects that rise out of it. |
| `scroller` | `RefObject<HTMLElement>` | Follow this scroll container instead of the nearest `GlassScroller` or the page. |
| `lensRef` | ref or `(lens) => void` | Receives the [`Lens`](#lens) while attached, and `null` after. |
| `drag` | `boolean` or options | Let a pointer, a finger or the arrow keys move it ([guide](#moving-glass)). |
| `tone` | `boolean` or `{ threshold }` | Follow the [backdrop's tone](#backdrop-tone): the element gets `data-glass-tone="light"` or `"dark"`. |
| `onToneChange` | `({ tone, luminance }) => void` | Called when the backdrop's tone changes (and once when first measured). Turns on `tone`. |
| `debug` | `boolean` | Open the engine's [debug panel](#debugging) while this element is mounted. |
| `ref` | ref | The rendered element. |
| …rest | | Passed to the element: `className`, `style`, event handlers, `aria-*`, children. |

Changing `fixed`, `overflow`, `scroller`, `interactive` or `tone` (turning it on or off, or a new threshold) reattaches the lens; everything else, `onToneChange` included, updates in place.

### `<GlassProvider>`

Sets [engine options](#engine-options) for the glass inside it. Optional; put it in a root layout so the engine outlives navigations. Options are read when the first lens starts the engine.

```tsx
<GlassProvider maxOutputScale={2}>{children}</GlassProvider>
```

### `<GlassScroller>`

A scroll container for glass to follow ([guide](#scroll-containers)). Takes `as` and passes everything else to the element. `primary` (default `true`) makes every lens in the provider follow it; set `false` for a panel whose glass lives inside it.

### `<GlassTabBar>`

| Prop | | |
| --- | --- | --- |
| `items` | `{ label, icon }[]` | `icon` is a name from `tabIcons` (`home`, `messages`, `bell`, `person`, `layers`, `search`) or any 24 × 24 SVG path, drawn stroked, and filled when selected. |
| `selected`, `onChange` | `number`, `(index) => void` | Controlled with both; otherwise the bar keeps its own selection. |
| `label` | `string` | Accessible name of the tab list. |
| `material` | `GlassMaterial` | The bar's glass. Default `{ preset: 'regular' }`, a capsule. |
| `lens` | `GlassMaterial` | The lifted lens. Default `{ preset: 'magnifier' }`. |
| `ink`, `selectedInk` | CSS colors | Default to the bar's CSS `color` and `accent-color`. |
| `pill` | CSS color | The resting selection platter. Default a faint black, or white when dark. |
| `overflow` | `number` | Room for the lens to rise into. Changing it rebuilds the bar. |
| `id`, `className`, `style`, `scroller` | | As on `Glass`. |

### Controls

| Component | Props |
| --- | --- |
| `GlassSwitch` | `label` (accessible name), `checked` + `onChange` or `defaultChecked`, `name` and `value` (default `on`) for forms, `aria-describedby`, `id`, `className`, `disabled` |
| `GlassSlider` | `label`, `value` + `onChange` or `defaultValue` (50), `min` (0), `max` (100), `step` (1), `name`, `aria-describedby`, `id`, `className` (sets the width; default 200 px), `disabled` |
| `GlassMenu` | `label` (button content), `aria-label` (when `label` isn't text), `items: { label, description?, href?, onSelect?, checked?, destructive?, heading?, separator?, disabled?, icon? }[]`, `cover` (default `true`), `open` + `onOpenChange` or uncontrolled, `preset` (default `regular`), `material`, `side` (default `below`), `align` (default `auto`), `absorb` (default `true`), `className` |
| `GlassSelect` | `label`, `options: { value, label, description?, icon?, disabled? }[]`, `value` + `onChange` or `defaultValue`, `placeholder` (`Select`), `name`, `size` (default `lg`), `disabled`, and the menu's `side`, `align`, `absorb`, `preset` and `material` |
| `GlassDialog` | `trigger`, `title`, `message`, `actions: { label, role?, onSelect?, disabled? }[]` (`role`: `cancel` or `destructive`; default a single OK), children (a field, say), `dismissible`, `width` (320), `open` + `onOpenChange`, `preset`, `material`, `className` |
| `GlassSheet` | `trigger`, `title` or `aria-label`, `detent` (`fit`, `medium` or `large`; default `fit`), `dismissible` (default `true`), children, and `open`, `onOpenChange`, `preset`, `material`, `className` as above |
| `GlassActionSheet` | `trigger`, `title`, `message`, `actions` as on `GlassDialog`, `side` (default `above`), `align` (default `center`), and the same `open` to `className` |
| `GlassPopover` | `trigger`, `aria-label`, children, `side` (default `below`), `align` (default `center`), `absorb` (default `true`), and the same `open` to `className` |
| `GlassToolbar` | `label`, `items: { label, icon?, onSelect?, active?, separator?, disabled? }[]`, `preset` (default `regular`), `material` |
| `GlassPageControl` | `count`, `value` + `onChange` or `defaultValue` (0), `label` (`Page`), `preset` (default `field`), `material` |
| `GlassSegmentedControl` | `label`, `items` (strings, or `{ value, label }`), `value` + `onChange` or `defaultValue`, `name`, `size` (`sm` 28, `md` 32, `lg` 40 px), `disabled`, `className`, `style` |
| `GlassButton` | `variant` (`glass` or `filled`), `destructive`, `tint`, `size` (`sm` 28, `md` 32, `lg` 40 px; default `lg`), `icon` (alone: a round icon button, which needs `aria-label`), `loading`, `preset` (default `field`), `material`, `href` (a link), `as` (a router's link, or any component that passes on `ref`, `className`, `style` and `data-*`), and every prop of what it renders, a `<button>` by default |
| `GlassStepper` | `label`, `value` + `onChange` or `defaultValue` (0), `min`, `max`, `step` (1), `name`, `disabled`, `decrementLabel`, `incrementLabel` |
| `GlassInput`, `GlassSearchField` | `icon`, `trailing`, `clearable` (a search field's default), `shortcut` (a hint such as `⌘K`), `onClear`, `size`, `preset` (default `field`), and every `<input>` prop |
| `GlassCheckbox` | `indeterminate`, `onChange(checked)`, children (its label), and every checkbox prop |
| `GlassRadioGroup` | `label`, `items` (strings, or `{ value, label, disabled? }`), `value` + `onChange` or `defaultValue`, `name`, `orientation`, `disabled` |
| `GlassProgress`, `GlassSpinner` | `value` and `max` (100; leave `value` out for an indeterminate bar), `label`; a spinner's `size` (16, 20 or 32 px) |

The switch is a `role="switch"` button with a 44 px tall hit area. The slider is a native `input type="range"`. Menus, selects, popovers and action sheets open in the browser's top layer (the `popover` attribute), so an `overflow: hidden` container can't clip them; Escape closes them.

### Hooks

| Hook | |
| --- | --- |
| `useLens(ref, config?, lensRef?)` | Glass on an element you render yourself. Takes `Glass`'s `preset`, `variant`, `tint`, `interactive`, `material`, `fixed`, `overflow`, `scroller`, `tone` and `onToneChange`; returns a ref to the lens. |
| `useGlassDrag(ref, drag)` | `Glass`'s `drag` for an element you render yourself ([guide](#moving-glass)). |
| `useGlassSource(ref, scroller?)` | Say when a canvas is drawn, instead of leaving glass to find out ([guide](#canvas-and-video)). Returns a function to call after drawing. |
| `useGlassEngine()` | The engine once glass on the page has started it (`null` before, and on the server): `stats()`, `tune()`, `measureFrames()`. It reads the engine without starting or holding it. |
| `useGlassScene(scroller?)` | The scene, for lower-level work with the [engine API](#engine-api). |

```tsx
function Card({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLens(ref, { preset: 'frosted' });
  return <div ref={ref} className="card">{children}</div>;
}
```

## Engine API

### `createGlassEngine(options?)`

Returns an engine with `createScene`, `stats`, `tune`, `measureFrames`, `debug`, `debugReport` and `dispose`.

#### Engine options

| Option | Default | |
| --- | --- | --- |
| `worker` | `true` | Render in a worker through a transferred canvas when the browser supports it. |
| `maxOutputScale` | `3` | Highest canvas pixels per CSS pixel for fixed lenses. `2` draws 44% of the pixels on a 3× phone, which suits frosted glass. |
| `textureBudget` | 48 MB | Byte ceiling for each fixed lens's resident tiles. |
| `reducedTransparency` | `true` | Honor `prefers-reduced-transparency`. |
| `promote` | `true` | Draw content moved, faded or blurred by an animation (a marquee, a pulsing glow, a card coming in) as its own layer under fixed glass, as the browser's compositor does, instead of repainting the glass's backdrop every frame. |
| `fallback` | `true` | Add the fallback styles to the page: frosted CSS glass at the material's blur until each lens draws (or without WebGL 2), fading out as the glass fades in. |
| `scrollPrediction` | `true` | Extrapolate the sampled scroll offset for fixed lenses. |
| `scrollLatency` | `0` | Milliseconds of predicted lead. Raise only after checking on the target device. |
| `scrollKeepalive` | `true` | Keep iOS Safari delivering fresh scroll offsets during toolbar transitions. |
| `displayBoost` | `true` | Keep ProMotion at full rate on iOS while a finger scrolls the page or drags glass. |
| `subpixelScroll` | `true` | Recover positions between WebKit's whole-pixel scroll reads during slow scrolls. |
| `touchAssist` | `true` | Move fixed glass with the finger between stale scroll reads while dragging. |
| `momentumAssist` | `true` | Carry fixed glass on at the latest speed when a read is stale after release. |
| `transitionScale` | `false` | A lower output scale for fixed lenses while an iOS toolbar transition moves the viewport. |
| `debug` | `false` | Open the [debug panel](#debugging). `?glass-debug` in the URL, or `localStorage` `oneglass-debug` set to `1`, opens it too. |

- `engine.stats()`: renderer (`worker`, `main` or `unavailable`), frames presented, scene reads, tiles painted, `uploads` and `uploadBytes`, `flowingMs` (main-thread time of flowing lenses), and `attached`, a list of every lens with its kind (`fixed` or `flowing`), state and `startup` (when it attached, its renderer was ready, its first tile was painted and it went live, in milliseconds since navigation).
- `engine.tune({ scrollLatency, scrollPrediction, maxOutputScale, transitionScale })`: adjust at run time.
- `engine.measureFrames(true)`: per-fixed-lens frame counts in `stats().lenses`.
- `engine.debug(on?)` opens or closes the [debug panel](#debugging); `engine.debugReport()` returns its report as text, or `undefined` while it's closed.

### Scenes

`engine.createScene({ root? })` gives a scene for the page (the default) or an element scroller.

| Method | |
| --- | --- |
| `attachLens(element, material?, options?)` | Make an element glass; with no material, Apple's `regular`. Options: `fixed`, `overflow`, `interactive` (answer a press; see [`bindPress`](#apples-glass-variant-tint-interactive)), `onScheme(dark)` (called when the element's color scheme changes), `tone` and `onTone({ tone, luminance })` (follow the [backdrop's tone](#backdrop-tone)). Returns a [`Lens`](#lens). |
| `registerSource(canvasOrVideo)` | Say yourself when a canvas is drawn ([guide](#canvas-and-video)); without it, glass finds it and checks it now and then. Returns `{ invalidate, dispose }`. |
| `invalidate()` | Re-read the scene after a change no observer can see. |
| `dispose()` | Detach every lens and source. |

### Lens

| Method | |
| --- | --- |
| `update(material, options?)` | Merge parameters into the material. The glass springs from what it shows to the result; `{ transition: false }` jumps (for a material you drive every frame yourself), and `{ transition: { response, dampingRatio } }` sets the spring. |
| `set(material, options?)` | Replace the material; fields it leaves out go back to the preset's or the defaults. Springs as `update` does. |
| `invalidate()` | Re-measure after the element moves in a way observers can't see. (Transitions and animations are followed already.) |
| `scheme()` | `'light'` or `'dark'`: the element's scheme as last read, or the side taken with `scheme: 'backdrop'`. |
| `tone()` | `{ tone, luminance }` as last measured, when the lens follows the [backdrop's tone](#backdrop-tone); otherwise `undefined`. |
| `dispose()` | Detach. |

### Also exported

`presets`, `presetNames`, `presetGroups` (Apple's and OneGlass's, for menus), `isPresetName`, `parameters` (every parameter's range, step and unit, for building your own controls), `resolveMaterial`, `mixMaterial`, `createTabBar`, `tabIcons`, `bindDrag`, `bindPress`, `bindSwitch`, `bindSlider`, `bindSegmented`, `bindStepper`, `bindInput`, `bindMenu`, `bindSelect`, `bindDialog`, `bindPopover`, `bindToolbar`, `bindPageControl`, `anchorPopover`, `listNavigation`, `pressDragSelect`, `glassThumb`, `thumbRest`, `thumbHeld`, `sliderThumbHeld`, `segmentThumbHeld`, and the motion primitives behind the controls: `Spring`, `liftMachine`, `controlLift`, `selectionLift`, `alertSpring`, `sheetSpring`, `deform`, `rubberBand`, `bounces` (whether an element allows a bounce on an axis: not under `overscroll-behavior: none`), `softLimit`, `animator`, `springEasing`, `springTransform`, `scrollKeepalive` and `touchDisplayBoost`.

## Materials

A material is a plain object. Name a preset and override what you need:

```tsx
<Glass variant="regular" material={{ blur: 6 }} />
<Glass preset="liquid" material={{ tint: 0.2, tintColor: '#ffd6e8' }} />
// or, anywhere: scene.attachLens(el, { preset: 'liquid', blur: 6 })
```

Every field carries JSDoc with what it does, its default and its range, so your editor shows it on hover.

### Presets

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/daltonlet/oneglass/main/docs/images/presets-dark.jpg" />
    <img alt="Apple's regular, clear and field glass, then OneGlass's nine other presets and a material of your own, each as a glass pill over the same backdrop of type, color and stripes." src="https://raw.githubusercontent.com/daltonlet/oneglass/main/docs/images/presets-light.jpg" width="820" />
  </picture>
</p>

Apple's glass, fitted to iOS 27:

| Key | | |
| --- | --- | --- |
| `regular` | Regular | Apple's regular glass: a milky tone that keeps the backdrop's color, heavy frost with the backdrop faintly legible through small glass, and a rim lit from above. The default. Turns into `regularDark` over dark content. |
| `clear` | Clear | Apple's clear glass, for over pictures and video: barely frosted, slightly lifted, with a deep bent rim under a bright gleam. The same on light and dark pages. |
| `field` | Field | The glass of Apple's controls (buttons, text fields, steppers): regular glass as it is at their size, however large it's drawn. Turns into `fieldDark` on dark pages. |

OneGlass's own:

| Key | | |
| --- | --- | --- |
| `liquid` | Liquid | Rida's fit of iOS regular glass with light frost, so the refraction beneath reads: rolled rim, milky tone. Turns into `liquidDark` on dark pages. |
| `magnifier` | Magnifier | 1.107× magnification with a wide bevel that hugs the rim. |
| `aaveSwitch` | Aave · rolled rim | A strong fold confined to a thin rim, full chroma, corner glow. |
| `aaveDome` | Aave · dome | A gentle dome with a thin bright border and a faint corner glow. |
| `studio` | Studio | Content bends into the rim before it arrives; light frost and a white veil. |
| `frosted` | Frosted | Heavy satin frost with a lifted, saturated body. |
| `smoked` | Smoked | Dark tinted glass for light text. |
| `bubble` | Bubble | A soap-bubble lens: outward bend, 1.2× magnification, strong fringe. |
| `crystal` | Crystal | Thick cut crystal: a deep inward fold, wide dispersion and a corner glow. |

Each dark version (`regularDark`, `clearDark`, `fieldDark`, `liquidDark`) can also be named, to pin it whatever the page's scheme. `PresetName` is the union of keys, and `isPresetName(value)` checks a string (from a URL, say) before you use it.

### Parameters

Defaults apply where neither the preset nor your material sets a value. Ranges are comfortable control ranges; the renderer accepts wider values.

| Parameter | Default | Range | |
| --- | --- | --- | --- |
| **Start** | | | |
| `preset` | `regular` when nothing else is set | | A preset name; the other fields override it. |
| `variant` | | `regular`, `clear` | Apple's name for its two glasses; the same as `preset`. |
| `scheme` | `'backdrop'` for `regular` with content, else `'auto'` | `auto`, `light`, `dark`, `backdrop` | Which variant of a light-and-dark preset to use; `backdrop` [follows what's behind the glass](#glass-that-adapts-to-its-backdrop). |
| **Shape** | | | |
| `radius` | CSS `border-radius` | 0 – 200 | Corner radius, when it should differ from the element's. |
| `bevel` | 0 px | 0 – 120 | Width of the curved rim. Zero follows the corner radius. |
| `curvature` | 2.5 | 0.5 – 12 | Falloff of the bend across the bevel: 1 is linear, 2.5 is Apple's bar, 8 hugs the edge. |
| `dome` | 0 | 0 – 1 | Bend as a round dome does (Apple's glass), instead of by `curvature`. |
| `smoothing` | 0 | 0 – 1 | Corner smoothing: 0 is the circle of `border-radius`, 1 is iOS's continuous corner. Capsules stay round. |
| **Refraction** | | | |
| `refraction` | 11 px | −80 – 120 | Largest displacement at the rim. Negative samples inward into a rolled lip; positive draws content in before it arrives. |
| `magnify` | 1 | 0.5 – 2 | Scale of the backdrop seen through the face. |
| `magnifyY` | 0 | 0 – 2 | Vertical magnification when it differs; 0 follows `magnify`. |
| `elevation` | 0 px | 0 – 40 | How far the glass floats above the page: toward the rim it shows what lies further out, as iOS's lifted thumbs do. |
| `dispersion` | 0.9 px | 0 – 24 | Separation of red and blue along the rim at full refraction. |
| **Frost** | | | |
| `blur` | 1.4 px | 0 – 40 | Gaussian frost, as a standard deviation. Set, it blurs everything behind the glass. |
| `frostGamma` | 2.2 | 0.5 – 3 | Gamma the frost averages in: 2.2 is linear light; lower keeps dark detail. |
| `clarity` | 0 | 0 – 1 | Share of the backdrop that shows sharp through the frost. This layer carries the bend, and the frost lies flat beneath it. `regular` has one, unless you set `blur` yourself. |
| `clarityBlur` | 0 px | 0 – 8 | Blur of that sharp layer. |
| **Tone** | | | |
| `lift` | 0 | −0.5 – 1 | Tone curve on luminance, keeping chroma: L′ = lift + gain·L − curve·L². |
| `gain` | 1 | 0 – 2 | The tone curve's linear term. |
| `curve` | 0 | −1 – 1 | The tone curve's squared term. |
| `saturation` | 1.08 | 0 – 3 | Color saturation; 1 leaves it unchanged. |
| `tint` | 0.08 | 0 – 1, or a CSS color | Mix toward `tintColor` after the tone curve. A color tints at the preset's own strength. |
| `tintShade` | 0 | 0 – 1 | How much of the backdrop's light and dark still shows in the tint, as through colored glass. |
| `tintColor` | `#ffffff` | any CSS color | The tint's color. |
| **Light** | | | |
| `lightAngle` | 0° | −180 – 180 | Direction the light comes from, clockwise from the top. |
| `specular` | 0.35 | 0 – 2 | Gleam of the rolled edge facing the light. |
| `specularWidth` | 1.2 px | 0.2 – 12 | Width of the edge that gleams. |
| `specularPower` | 3 | 0.5 – 12 | Angular falloff of the gleam. |
| `lightWrap` | 0 | 0 – 1 | Carry a corner's full gleam onto the sides beside it (iOS 26's rim, lit along the whole top and left). |
| `glint` | 0.5 | 0 – 1.5 | Gleam on the opposite rim, as a share of `specular`. |
| `sheen` | 0.06 | 0 – 0.6 | Screen-blended sheen along both lit arcs. |
| `sheenDepth` | 6 px | 0.5 – 40 | How far the sheen reaches in from the rim. |
| `glow` | 0 | 0 – 1 | Broad highlight on the corners along the light axis. |
| `glowSpread` | 0.5 | 0.05 – 1 | How wide the glow spreads. |
| `rimLine` | 0 | −1 – 1 | Thin line just inside the edge: white when positive, a dark hairline when negative. |
| `ambient` | 0 | 0 – 1.5 | How much the rim picks up bright color from just outside the glass. |
| `rimLineWidth` | 1 px | 0.25 – 6 | Width of the rim line. |
| `outline` | 0 | 0 – 1 | Dark hairline just outside the glass, along its sides (iOS 27's). It fades as the page brightens, and takes 0.83 px of the element's box. |
| `outlineEven` | 0 | 0 – 1 | How much of the outline runs along the top and bottom too. |
| `shoulder` | 0 | 0 – 0.5 | Soft shading just inside the lit edge: what gives a clear lens its body on a plain page. |
| `innerShadow` | 0 | 0 – 1 | Darkening of the rim facing away from the light. |
| `innerShadowWidth` | 8 px | 1 – 48 | Width of the inner shadow. |
| `adaptive` | 0 | 0 – 1 | Highlights darken instead of lighten over bright backdrops. |
| **State** | | | |
| `pressed` | `false` | | Show the preset's pressed state (a thicker veil, for Apple's glass). `interactive` sets it while held. |
| **Debugging** | | | |
| `inspection` | `false` | | Draw the rebuilt backdrop without optics, to check that the glass lines up with the page. |

`mixMaterial(a, b, t)` interpolates two materials, for animating between them.

## What the glass can see

The engine repaints the page from the DOM. It reads:

- text, at the browser's own measured positions;
- solid colors, and linear, radial and conic gradients (repeating ones too), including layered patterns sized, positioned and repeated with `background-size`, `-position` and `-repeat`;
- background images from URLs, from the same origin or served with CORS, sized, positioned and repeated likewise;
- borders and per-corner elliptical radii;
- box shadows, outer and inset, blurred and spread;
- `::before` and `::after` that are absolutely positioned (underlines, overlays, badges, rules);
- 2D transforms (`transform`, `translate`, `rotate`, `scale`): rotated, scaled and skewed content, nested or not;
- opacity and `filter`: blur, drop shadow and the color functions (blurs are worked out at the resolution they need, and a filtered image, or in Safari any filtered element, is filtered once and kept, so a wall of blurred photos or a large blurred glow stays cheap);
- gradient (or image) text, with `background-clip: text`;
- `mask-image`: gradients and images, layered and combined with `mask-composite` (fading rows, gradient borders);
- inline SVG: paths, basic shapes, `<use>` and images, filled and stroked with colors or gradients, clipped and masked, with their transforms (icon sets, logos, device frames);
- transitions and CSS or Web animations, followed frame by frame while they run on or near the screen, and under fixed glass what scroll-driven animations reveal;
- `<img>` images from the same origin, or served with CORS;
- `<video>` and `<canvas>` elements, WebGL included, from the same origin or served with CORS;
- under fixed glass, a `position: fixed` picture, video or canvas that the page scrolls over.

It leaves out:

- in-flow pseudo-elements and generated text (`content: "→"`): their boxes can't be measured;
- 3D transforms, which draw at their on-screen bounding box;
- SVG images, as `<img>` or CSS backgrounds, and inside inline SVG: text, patterns, markers and filters;
- `clip-path` in CSS;
- other glass: lenses don't refract each other yet, except that a panel (menu, dialog, sheet, popover) shows the glass it covers, and glass inside a panel or control shows what it sits on;
- in the backdrop of a fixed lens, the sticky header carrying the glass and other `position: fixed` elements. A background that stays behind the page is shown, unless it's small, over the content, or on top of a gradient or picture;
- anything under `data-glass-exclude`. Use it on content that changes constantly (a clock, a counter) so it doesn't trigger re-reads.

Turn on `inspection` to see exactly what a lens sampled.

## Performance

- Flowing lenses draw only while on screen, and only when they or their backdrop change; scrolling the page never redraws them. Fixed lenses send only a scroll position per frame while scrolling.
- A DOM change repaints only the glass over it. When a change stays inside a box that keeps its size (a live counter, a clock, a re-rendered card), lenses and tiles elsewhere keep their pixels; a change that moves layout repaints everything, as it must. Scrolling a panel nested in the page repaints only the glass over that panel.
- A header or tab bar (`fixed` or `sticky`, with a positive `z-index`) is painted once and laid over the page's picture, so a sheet over a scrolling page, or a button passing under the bar, doesn't repaint for it. Glass inside a sheet or dialog draws from the panel's own glass on the GPU.
- Many flowing lenses share one read of the page per change, and do their layout reads together each frame, not between each other's writes.
- Text is measured lazily, as tiles that contain it are first painted, so very long pages read only what comes near a lens.
- Lower `maxOutputScale` to 2 for frosted glass on 3× phones, and `textureBudget` on memory-constrained devices.
- A lens that moves (dragged, animated, or under a scroll panel beside it) is drawn on the page thread in the frame that moved it, then returns to the worker once it rests. On an iPhone 17 Pro Max, a 200 px magnifier moved every frame had its glass on time on 100% of frames at 120 Hz, for about 0.6 ms of main thread per frame.
- Pages need no restructuring. A marquee, a carousel, a pulsing glow, or content that slides, fades or blurs in and out under fixed glass is drawn as its own layer that the worker moves, as the browser's compositor does. Content painted over it keeps it on the repaint path, at up to 60 repaints a second under the glass. Images that load later, fonts, and the bursts of changes a page makes while it loads repaint only what they touch. An animation library writing styles every frame (Motion, GSAP) moves such a layer too; where the element can't be one, it costs a repaint of the glass over the area it moves through, not of the page.
- Pictures much larger than they're shown are fine. From 2 megapixels up, a worker decodes a copy at about the size it's shown at, so the page isn't held up while the browser decodes the file.

## Browser support

OneGlass draws the same glass in Safari, Chrome and Firefox: refraction comes from its own WebGL renderer, not from SVG filters in `backdrop-filter`, which only Chromium supports. WebGL 2 is required; without it, lenses report `data-glass="unavailable"` and `fallback.css` takes over. Rendering moves to a worker where `OffscreenCanvas` and module workers are available, and runs on the main thread otherwise. Tested in Safari on iOS and macOS, and in Chrome on macOS.

The workers load as separate chunks in webpack (Next.js), Turbopack (Next.js 15.5 production builds) and Vite 6, all checked in Chromium and WebKit. TypeScript resolves `oneglass/react` under every `moduleResolution`, including the `node` setting Next.js writes into new projects.

## Troubleshooting

**The glass is blank or shows the wrong thing.** Turn on `inspection`. Check [what the glass can see](#what-the-glass-can-see): pseudo-elements and cross-origin images without CORS are the usual causes.

**Fixed glass doesn't follow a scroll container.** Wrap the content in `GlassScroller`, or pass `scroller={ref}`. For a lens positioned beside the scroller rather than `position: fixed`, add `fixed`.

**A `position: fixed` element draws as a flowing lens.** An ancestor has a transform, filter, `backdrop-filter`, `contain` or `will-change` that makes it the fixed element's containing block. Move the glass out of it, or pass `fixed`.

**The worker doesn't load.** The engine spawns `new Worker(new URL('./render.worker.js', import.meta.url), { type: 'module' })`, a pattern webpack, Turbopack and Vite all bundle (each tested). If your bundler can't, the engine falls back to the main thread; `engine.stats().backend` tells you which you got.

**`next build` fails prerendering `/404` with "&lt;Html&gt; should not be imported".** Your shell sets `NODE_ENV` to something other than `production`. Build with `NODE_ENV=production`.

## Credits

OneGlass grew out of the work of people who showed what glass on the web could be. Thank you:

- **Rida**, whose iOS 26-style web demo set the look and motion OneGlass is tuned against, and whose post on [bypassing iOS Safari's 60 fps limit](https://rida.dev/blog/bypassing-ios-safari-60-fps-limit) showed how to make it move at the display's full rate. OneGlass adapts both into an engine.
- **Aave**, whose [Building glass for the web](https://aave.com/design/building-glass-for-the-web) laid out the lens principles so clearly. The `aaveSwitch` and `aaveDome` presets carry their name.
- **Sam Asante**, whose [liquid-glass](https://github.com/samasante/liquid-glass) is a fantastic derivation of Aave's lens principles into a lens over the live DOM.
- **Kelvin Zhang**, whose [Glisse](https://glisse.kelvinzhang.com) measured Apple's Liquid Glass and its controls so carefully: the buttons, stepper and fields, the press that `interactive` gives any glass, and the SwiftUI-style `variant`, `tint` and `interactive` all follow its numbers and names, and the `regular`, `clear` and `field` presets began from them.
- **Moerat**, whose [Liquid Glass](https://moerat.dev/liquid-glass) is the most beautiful we've seen on the web. OneGlass's frost follows the way theirs averages light, `regular` glass turns light and dark the way their glass changes with what's behind it, and the controls move the way theirs do. Thanks too to those Moerat builds on and credits: [Glass HQ](https://github.com/Glass-HQ/liquid-glass), for the renderer it began from, and **ktiays**, for the motion and optics of [UiUi](https://github.com/ktiays/UiUi), [Respring](https://github.com/ktiays/Respring) and [IPR](https://github.com/ktiays/IPR).
- **Luca Perullo**, whose [simple-liquid-glass](https://github.com/lucaperullo/simple-liquid-glass) benchmark tooling set the bar for measuring glass honestly, and shaped how OneGlass measures itself.

From there, OneGlass brings its own: a scene reader that rebuilds the DOM into texture tiles, a compositor that redraws only what changed, and fixed glass that samples the scroll position twice a frame to keep up with native scrolling, momentum and rubber-banding on every browser.

## License

[MIT](https://github.com/daltonlet/oneglass/blob/main/LICENSE) © Dalton Letorney
