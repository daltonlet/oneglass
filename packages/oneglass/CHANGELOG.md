# Changelog

## 0.4.0

Apple's glass is now fitted to iOS 27, it adapts to what's behind it, and there are dialogs, sheets, popovers and a select to go with it.

No export was removed or renamed, but **the default glass looks different**, so read the next part before you upgrade.

### What will look different

- **`regular`, `clear` and `field` are fitted to iOS 27.2**, measured against SwiftUI's own glass ([how close it comes](https://github.com/daltonlet/oneglass/blob/main/docs/apple-glass.md)). `regular` lets the backdrop show faintly through small glass, as Apple's does, and turns into a heavier frost on panels. If you set a `blur` of your own, everything behind the glass is blurred by that much, as before.
- **`regular` glass turns light or dark with its backdrop**, and its text turns with it. This is the default for `regular` glass with content in it. Text with a color of its own doesn't turn. To keep the old behavior, set `scheme="auto"`.
- **`clear` glass keeps its text readable:** it adds a soft veil or a little frost where the backdrop needs it. `scheme="auto"` turns this off too.
- **The frost is a true Gaussian.** Glass over dark, detailed content looks a little brighter, because the old blur lost the light in small text.
- **Controls take iOS 27's sizes and motion.** The switch is 63 × 28 px (was 62.1 × 26).
- **Menus open over their button** and are 250 px wide (was 264). `cover={false}` opens them beside it, and `--lg-menu-width` sets the width.

OneGlass's own presets (`liquid`, `frosted`, `crystal` and the rest) keep their settings.

### Added

- **Panels:** `GlassDialog`, `GlassSheet`, `GlassActionSheet`, `GlassPopover` and `GlassSelect`. They're native dialogs and popovers, so there's no portal or focus trap to set up, and their glass shows the glass they cover.
- **`GlassToolbar` and `GlassPageControl`.**
- **Menu rows** take a `description`, a `checked` mark, a `heading` and `destructive`.
- **Engine bindings for all of them:** `bindDialog`, `bindPopover`, `bindSelect`, `bindToolbar` and `bindPageControl`.
- **`scheme="backdrop"`** makes any preset with a dark version follow what's behind it. Small glass side by side changes together.
- **Material parameters:** `dome`, `smoothing`, `elevation`, `clarity`, `clarityBlur`, `tintShade`, `outline`, `outlineEven`, `shoulder` and `ambient`. All are 0 by default.
- **`springTransform`** turns a spring into keyframes that every browser runs on the compositor.

### Faster

- **Small animations cost much less.** In 0.3.0 one loading spinner, even a hidden one, sent 480 changes a second to the glass on the page. A hidden one now costs nothing, and a visible one is a single change a frame for the glass over it.
- **Menus move on the compositor in Safari,** so they stay smooth while the page is busy.
- **`fixed` glass beside a scroll panel** runs only near the screen, and finished frost is reused while the page scrolls.

### Fixed

- Glass in a scroll container kept its old colors when a theme class or attribute changed outside it.
- iOS Safari took a touch back from a switch, slider or segmented control when the finger drifted down, dropping the thumb partway.
- An open menu could make iOS Safari cut the page off at its toolbars.
- Fixed glass, tab bars included, flashed its CSS fallback while Safari's smooth scroll crossed a long page.
- At some widths Safari undid a click on a tab: the bar went back to the old tab a moment later.
- A tab bar's HTML labels, shown until its glass is live, took the font of a site's own button reset.
- Controls lost some of their colors in Next.js builds with Turbopack, unless a stylesheet of yours set `color-scheme`.

## 0.3.0

- **Debug panel:** `<GlassProvider debug>`, `<Glass debug>` or `?glass-debug`.
- **Backdrop tone:** `tone` and `onToneChange` report whether a lens's backdrop is light or dark.
- Fewer repaints on real pages while they load, animate and show lazy images, and cheaper CSS filters in Safari.

## 0.2.0

- **Apple's `regular` glass is the default.** `variant`, `tint` and `interactive` follow SwiftUI's names.
- **New controls:** segmented control, button, stepper, input, search field, checkbox, radio group, progress and spinner.
- Fixed glass in sticky headers, and content moved by long animations drawn as layers.

## 0.1.1

- Inline SVG and gradient text show in the glass, and running animations are followed.
- Fixed an error on pages using Tailwind's `translate` utilities.

## 0.1.0

First release.
