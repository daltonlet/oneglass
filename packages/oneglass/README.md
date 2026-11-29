# oneglass

Liquid glass for the web. OneGlass reads the page under a glass element, rebuilds it as texture tiles, and refracts it through a WebGL 2 lens. Fixed glass (navbars, tab bars) follows native scrolling on the display's schedule, including iOS Safari's momentum, toolbar transitions and rubber-band overscroll.

```bash
npm install oneglass
```

## React

The components render plain markup on the server and attach glass after hydration, so they work with Next.js server components, static rendering and client-side routing without extra setup.

```tsx
// app/layout.tsx
import { GlassProvider } from 'oneglass/react';
import 'oneglass/controls.css'; // only for GlassSwitch, GlassSlider and GlassMenu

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

```tsx
// Any component: a fixed navbar.
import { Glass } from 'oneglass/react';

export function Navbar() {
  return (
    <Glass as="header" preset="clear" material={{ radius: 999 }} className="navbar">
      …
    </Glass>
  );
}
```

`GlassProvider` is optional; it sets engine options (`worker`, `scrollLatency`, `maxOutputScale`, …) for the glass inside it. In a root layout its engine outlives navigations between pages, and lenses that unmount and remount in the same navigation keep the engine's tiles. Without a provider, glass shares an engine with default options.

### Components

| Component | |
| --- | --- |
| `Glass` | Any element with glass behind its content. `as` picks the element (`div` by default); `preset` names a starting material from `presets` and `material` overrides it; the other props go to the element. `position: fixed` elements are drawn as fixed lenses; pass `fixed` for one positioned beside a scroller. `lensRef` receives the lens (a ref, or a function). |
| `GlassScroller` | A scroll container that glass follows instead of the page, for app shells. Lenses anywhere in the provider follow it; with `primary={false}`, only those inside it do. Give it a size and `overflow: auto`. |
| `GlassTabBar` | A floating tab bar whose lens lifts and follows the finger. `items`, `selected`, `onChange`, colors and materials. |
| `GlassSwitch`, `GlassSlider`, `GlassMenu` | Controls whose thumbs or panels turn to glass. Need `oneglass/controls.css`. |

### Hooks

| Hook | |
| --- | --- |
| `useLens(ref, config, lensRef?)` | Glass on an element you render yourself. Same options as `Glass`. |
| `useGlassEngine()` | The engine once mounted, for `stats()`, `tune()` and `measureFrames()`. |
| `useGlassScene(scroller?)` | The scene for custom integrations. |
| `useGlassSource(ref)` | Keeps the glass in step with a canvas or video; returns a function to call after drawing. |

### App shells and element scrollers

On iOS, Safari hands the page a new scroll offset on more frames for an overflow element than for the document (about 103 against 77 positions a second on an iPhone 17 Pro Max), so fixed glass over an element scroller moves more smoothly:

```tsx
<GlassProvider>
  <GlassScroller as="main" className="app-scroll">{children}</GlassScroller>
  <GlassTabBar className="tab-bar" items={tabs} selected={tab} onChange={setTab} />
</GlassProvider>
```

```css
.app-scroll { position: fixed; inset: 0; overflow-y: auto; overscroll-behavior: contain; }
.tab-bar { position: fixed; left: 12px; right: 12px; bottom: 24px; height: 66px; }
```

Trade-offs on iOS Safari: it doesn't draw a full-screen fixed element beneath its floating toolbar, and it doesn't minimise the toolbars while an element scrolls.

## Without React

```ts
import { createGlassEngine, presets } from 'oneglass';

const engine = createGlassEngine();
const scene = engine.createScene({ root: document.body }); // or an element scroller
const lens = scene.attachLens(document.querySelector('header')!, { ...presets.clear.material, radius: 999 });

lens.update({ blur: 4 });
engine.dispose();
```

## Bundlers

The engine renders in module workers spawned as `new Worker(new URL('./render.worker.js', import.meta.url), { type: 'module' })`. Next.js's webpack build bundles them from that pattern (tested here); Turbopack and Vite support the same pattern. Where workers aren't available, it renders on the main thread.

## What the glass can see

Text, solid and gradient backgrounds, borders and radii, images, and registered canvas and video sources. It leaves out pseudo-elements, box shadows, transforms, filters and other glass. Mark content to leave out with `data-glass-exclude`.
