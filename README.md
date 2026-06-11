# Aave Glass Demo

Unminified TypeScript/React port of the Aave Glass displacement-refraction system, extracted from production Turbopack bundles in `reference/`.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000):

- **/single** — one draggable glass lens with parameter controls (spring-smoothed drag + handle chrome)
- **/multi** — three lenses using multi-lens Safari filter pooling + per-lens drag handles
- **/showcase** — switch, slider, toggle group, dropdown, and video control demos
- **/navbar** — fixed liquid-glass navbar refracting a live scroll target without duplicating page content

## Library

Source lives in [`src/lib/aave-glass/`](src/lib/aave-glass/):

```ts
import AaveGlass, { DEFAULT_LENS_PARAMS, AAVE_GLASS_SELECTOR } from "@/lib/aave-glass";

AaveGlass.General.Provider;
AaveGlass.General.RefractionTarget;
AaveGlass.General.RefractionGroup;
AaveGlass.General.ScrollRoot;
AaveGlass.FixedNavbar;
```

Fixed overlays can refract live scrolling content by registering the source once:

```tsx
<AaveGlass.General.Provider>
  <AaveGlass.FixedNavbar lens={lens}>Nav content</AaveGlass.FixedNavbar>

  <AaveGlass.General.ScrollRoot>
    <AaveGlass.General.RefractionTarget>
      <PageContent />
    </AaveGlass.General.RefractionTarget>
  </AaveGlass.General.ScrollRoot>
</AaveGlass.General.Provider>
```

## Reference files

Original minified chunks are kept in `reference/` for golden comparison, including:

- `glass_minified.js` — main AaveGlass module
- `77837f59d698aeb9.js` — `erf` + `computeDomeConstants` / `domeGradient`
- `56ff40b2ec692602.css` — glass container styles (`__3yrmUG__container`)

## Safari notes

The port preserves Safari-specific behavior from the original:

- Filter ID versioning on every map/layout update
- iOS `userSpaceOnUse` filter units
- 4-slot legacy + 8-slot multi-lens filter pools
- `-webkit-backdrop-filter` / `-webkit-mask-image`
- Dev diagnostics (`__diag*` helpers) in development

On iOS, the demo sets `filterResolution={2}` to reduce SVG filter footprint.
