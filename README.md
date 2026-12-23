<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.jpg" />
    <img alt="Glass lenses refracting a heading, gradients and stripes." src="docs/images/hero-light.jpg" width="720" />
  </picture>
</p>

# OneGlass

Liquid glass for the web: a WebGL engine that rebuilds the DOM under a glass element and refracts it, in step with native scrolling, with React bindings.

**Using it?** Start with the [package README](packages/oneglass/README.md): installation, guides and the full API. This page is for working on the library itself.

## The repository

| Path | |
| --- | --- |
| [`packages/oneglass`](packages/oneglass) | The library: the engine (`oneglass`), React bindings (`oneglass/react`), and the `controls.css` and `fallback.css` stylesheets. Built with tsup to ESM and types. |
| [`apps/site`](apps/site) | A Next.js demo site on the built package: the [showcase](apps/site/app/showcase), a one-file [sandbox](apps/site/app/sandbox/page.tsx), and React versions of the engine demos. |
| [`playground`](playground) | Plain TypeScript demos served straight from the package source: the fixed navbar with its tuner, the tab bar device-test page, studies and scroll probes. |
| [`tests`](tests) | Playwright suites for both. |
| [`docs`](docs) | Design notes and measurements: [keeping glass cheap](docs/performance.md), the [fixed navbar and iOS audit](docs/fixed-navbar-audit.md) and the [glass components](docs/glass-components.md). |
| [`reference`](reference) | Rida's and Aave's original bundles, for comparison only. Nothing imports them. |

## Developing

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` builds the package, then rebuilds it on change and serves the site at [localhost:4174](http://localhost:4174): [/showcase](http://localhost:4174/showcase), [/sandbox](http://localhost:4174/sandbox) and the engine demos.

```bash
npm run playground
```

The plain TypeScript playground runs at [127.0.0.1:4173](http://127.0.0.1:4173). Set `PORT=` to move it, and `HOST=0.0.0.0` to open it from a phone on the same network. The main device-test page is [tabbar.html](http://127.0.0.1:4173/playground/tabbar.html); add `?debug` for the frame meter, whose **Copy** button puts a plain-text report on the clipboard.

`npm run build` and `npm run typecheck` cover every workspace. For the site's production build, run `NODE_ENV=production npx next build` in `apps/site`, with the dev server stopped.

## Testing

The suites use Python Playwright 1.58. With [uv](https://docs.astral.sh/uv/), no install is needed. Start the playground on a spare port (`PORT=4183 npm run playground`) alongside `npm run dev`, then:

```bash
uv run -q --with playwright==1.58.0 python tests/site_browser.py --url http://127.0.0.1:4174
```

```bash
uv run -q --with playwright==1.58.0 python tests/compositor_browser.py --vanilla http://127.0.0.1:4183 --react http://127.0.0.1:4174 --browsers webkit chromium
```

```bash
uv run -q --with playwright==1.58.0 python tests/navbar_browser.py --url http://127.0.0.1:4183/ --browsers webkit chromium
```

```bash
uv run -q --with playwright==1.58.0 python tests/tabbar_browser.py --url 'http://127.0.0.1:4183/playground/tabbar.html?tuner=off' --browsers webkit chromium
```

Run the tab bar suite again with `&scroller` added to the URL. The navbar suite compares glass and page pixels, checks the static optics, and exercises jumps, reloads and native smooth scrolling. In Safari, WebDriver screenshots don't capture a coherent compositor frame, so treat its motion figures as unreliable there ([details](docs/fixed-navbar-audit.md#measurements)).

```bash
uv run -q --with playwright==1.58.0 python tests/idle_browser.py --url http://127.0.0.1:4183 --react http://127.0.0.1:4174 --browsers webkit chromium
```

The idle suite checks that glass with nothing to do costs nothing, on a small page and all the way down the showcase. Run it after any change to how the engine reads, repaints or schedules, and read [keeping glass cheap](docs/performance.md) first: it has the rules and the slowdown they come from.

Scroll behavior on iOS can only be judged on a device. Check in the iOS Simulator first, then on a phone with `?debug`.

## Sources

- Rida's iOS 26-style web demo, the visual and motion reference throughout, and his post on [bypassing iOS Safari's 60 fps limit](https://rida.dev/blog/bypassing-ios-safari-60-fps-limit).
- Aave's [Building glass for the web](https://aave.com/design/building-glass-for-the-web), for its lens principles, and the namesake of two presets.
- Sam Asante's [liquid-glass](https://github.com/samasante/liquid-glass), a derivation of Aave's lens principles into a lens over the live DOM.
- Luca Perullo's [simple-liquid-glass](https://github.com/lucaperullo/simple-liquid-glass), whose benchmark tooling shaped ours ([review](docs/simple-liquid-glass-review.md)).
- Moerat's [Liquid Glass](https://github.com/unzoid/liquid-glass), whose blur and backdrop-adaptive glass shaped ours, and the work it credits: Glass HQ and ktiays ([review](docs/moerat-liquid-glass-review.md)).
