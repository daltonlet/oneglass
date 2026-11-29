# OneGlass

Liquid glass for the web: a WebGL engine that rebuilds the DOM under a glass element and refracts it, with React bindings. Published as the `oneglass` npm package (not yet released).

## Layout

- `packages/oneglass` — the library. `src/index.ts` is the engine entry (`oneglass`), `src/react/` the React bindings (`oneglass/react`), `src/controls.css` the control styles. Built with tsup to `dist/`.
- `apps/site` — Next.js 15 demo site on the built package: `/showcase`, `/sandbox`, and engine demos (`/navbar`, `/tab-bar`, `/studies`).
- `playground` — plain TypeScript demos served straight from the package source by `scripts/vanilla.mjs`, with an import map for `oneglass`.
- `tests` — Playwright suites (Python).
- `docs` — measurements and design notes. `reference/` holds Rida's and Aave's original bundles for comparison; nothing imports them.

## Commands

- `npm run dev` — build the package, then watch it and run the site at localhost:4174.
- `npm run playground` — the vanilla playground at 127.0.0.1:4173 (`PORT=` and `HOST=0.0.0.0` for a phone).
- `npm run build`, `npm run typecheck` — all workspaces.
- Tests use Playwright 1.58 to match the cached browsers: `uv run --with playwright==1.58.0 python tests/<suite>.py`. Suites: `site_browser.py` (site), `tabbar_browser.py` (add `--url '…/playground/tabbar.html?tuner=off&scroller'` for element scrollers), `navbar_browser.py`, `compositor_browser.py` (needs both servers).

## Conventions

- Prettier: single quotes, 120 columns (`.prettierrc.json`). Format only files you touch.
- Check iOS behaviour in the iOS Simulator (iPhone 17 Pro Max, Safari) before asking for a device test. The simulator's frame rate isn't meaningful; the playground's `?debug` meter on a real phone is.
- Lenses that move with the page draw only while on screen; tests must scroll them into view before waiting for them.
- `next build` fails prerendering `/404` if the shell's `NODE_ENV` isn't `production`; build with `NODE_ENV=production`.
- Stopping a background `npm run dev -w oneglass` can leave its `tsup --watch` child running with an old config; check `ps` if `dist/` files vanish.

## To do

- [ ] **Draggable lenses.** Dragging a lens that moves with the page lags badly: every move re-reads geometry and redraws through the shared backend. Removed from the showcase and sandbox until it is optimised (the engine fixtures in `/studies` and the vanilla playground still have one). Likely direction: move the lens on the compositor with a transform and resample from resident tiles, as fixed lenses do.
- [ ] **Scene reader: `background-position` / `background-repeat`.** A gradient layer sized and positioned into part of an element is drawn across the whole box.
- [ ] **Scene reader: pseudo-elements, box shadows, transforms, filters, `conic-gradient`, URL background images.**
- [ ] **Glass over glass.** Lenses don't refract each other.
- [ ] **`prefers-reduced-transparency`.** Not read yet.
- [ ] **iOS top bounce.** Invisible to the page; Rida's rubber-band model (coefficient 0.55, spring response 0.4 s) isn't built.
- [ ] **Touch assist in element scrollers.** On an iPhone the touch estimate ran 6.5 px from reads in `?scroller` mode; compare with page mode and tune if it's worse.
- [ ] **Bundlers.** Worker loading is tested with Next.js's webpack build only; check Turbopack and Vite.
- [ ] **Release.** Choose a license and publish `oneglass` to npm.
