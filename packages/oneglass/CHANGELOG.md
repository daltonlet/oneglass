# Changelog

## 0.7.0

Glass on heavy pages: large blurs and shadows, cards that float, a video behind the content, masked and gradient SVG.

There's nothing to change in your app, but its glass can look different: over a video, a canvas or a background that stays, it now shows them, where it used to show the page without them. A large video under glass takes work that leaving it out didn't: in Safari's engine on a Mac, a page with a glass header over a 4K one runs at 88 frames a second, where 0.6.1 ran at 110 to 115. Put `data-glass-exclude` on the video in your markup to leave it out as before. The only addition to the API is a counter in `engine.stats()` (`handoverMs`).

### Faster

- **Blurs and shadows are worked out once, in Safari.** A filtered element was blurred again whenever anything near it changed. Its picture is now kept until something in the element itself changes.
- **Scrolling past animated content repaints less of the glass**, and hands less of it over at the wrong moment. Something that moved used to repaint the glass over everything between its old and new place, and Safari had the page wait for painting still under way.
- **Glass on a card that floats no longer resends its background on every frame.** The card's picture goes along with it, and what's behind is painted again only when it's off by half a pixel.
- What's costly to repaint and never stops changing is repainted less often, so the page keeps its frame rate.

### Added

- **Videos and canvases show in the glass by themselves.** Videos are followed frame by frame; a canvas is checked now and then, and followed at up to 30 frames a second while it changes. `useGlassSource` and `scene.registerSource` still work, and are the way to show a canvas's drawing at once ([guide](https://github.com/daltonlet/oneglass/blob/main/packages/oneglass/README.md#canvas-and-video)).
- **Backgrounds that stay while the page scrolls** (`position: fixed`: a picture, a video, a canvas) show in fixed glass. They were missing from it.
- **`mask-image`**, with gradients and images, layered, and with `mask-composite`: rows that fade at their ends, gradient borders. Masked content was drawn whole.
- **Inline SVG**: gradients, clip paths, masks, `<use>`, `<symbol>`, images, and dash offsets. Device frames came out as solid shapes.

### Fixed

- The background and border of an inline element that wraps over several lines are drawn line by line, not as one box around all of them.
- Rounded borders whose sides differ in width or color follow the corner as the browser draws it.
- In Chrome, filtered images and repeating conic gradients are drawn as the browser draws them.

## 0.6.1

Fixed glass copes with a busy page as it is: pictures far larger than they're shown, content that swaps with a blur, decoration that never stops moving. Nothing to change in your app; the only addition to the API is a counter in `engine.stats()` (`tileParts`, the tiles painted only in part).

### Faster

- **Content that comes and goes under fixed glass moves with it as a layer**, as long decorative animations already did. What fades, slides, scales or blurs as it enters or leaves (Motion, CSS transitions and animations, `element.animate()`, also when a script moves it by its `style`) is painted into the glass once; its movement, opacity and blur are then worked out on the GPU, off the page's main thread. A wall of logos that swap with a blur had kept Safari repainting and reading pixels back for as long as it was under the glass.
- **Large pictures no longer hold up the page.** The first time a picture of 2 megapixels or more comes under glass, a worker decodes a copy of about the size it's shown at. Safari used to decode the whole file on the main thread: 55 to 90 ms for logos of 16 and 25 megapixels. Glass that hasn't shown yet waits for such pictures up to 0.6 seconds; after that they appear in it as soon as they're there. Where a worker can't have the file (a content security policy, another site's image without CORS), it's drawn as before.

### Fixed

- Fixed glass over a decorated landing page could keep the page busy all the time, above all in Safari:
  - An element left with `filter: blur(0px)` by its entrance (Motion does this, and so does a CSS animation that fills forwards) was blurred by nothing again on every repaint.
  - A repeated gradient, such as a dot grid, was drawn one dot at a time, the ones out of view included.
  - Slow `transform` animations under the glass repainted it on every frame where they could have been moved as layers: inside a `mask-image`, with a moving `::before` or `::after`, near a large headline, or on a page with a lot of content after them.
- Glass over something that moves by itself is drawn once per 120 Hz frame, not up to four times per page frame.
- A blurred element could show faint light lines across it in the glass in Chrome, where the parts the glass is painted in meet.
- Something small that keeps changing under fixed glass, such as a counter, repaints only its own place in the glass. It used to repaint the glass's whole width at every step.
- What a script fades in or out (`element.animate()`) beside something already moving under the glass is followed there within about 50 ms, not up to a quarter second late, and what's paused is shown where it stopped, not a frame before.
- Fixed glass shows what a scroll-driven animation (`animation-timeline: view()` or `scroll()`) reveals. A section still transparent when the glass read ahead was missing from it once it had scrolled there.

## 0.6.0

A sheet's bottom corners match the phone's, and glass follows each corner of its element.

### Added

- **A sheet's bottom corners match the screen's.** In an app opened from an iPhone's home screen, or in a native app's full-screen web view, the lower corners of a `GlassSheet` now run alongside the phone's own, with the same gap all the way round, as iOS draws its sheets. No setup: OneGlass knows the corners of every iPhone from the 6s on. In Safari itself, where the toolbar is below the sheet, and on phones it doesn't know, a sheet looks as it did. `--lg-sheet-bottom-radius` sets the radius yourself.

### Changed

- Glass follows each corner of its element's `border-radius`. When corners differed, all four took the largest. (`resolveMaterial` takes them as `corners`, beside `radius`.)

### Fixed

- Glass in a fixed bar could stay cut off partway across after an iPhone Duo was folded with the page open. iOS sometimes moves such a bar a moment after it says the screen has changed; the glass, and a menu open from the bar, now go with it.

## 0.5.0

Sheets full of glass scroll smoothly, a glass button can be a link, and the press that closes a menu does nothing else.

### Added

- `GlassButton` takes an `href`, which makes it a link, and `as` for a router's: `<GlassButton as={Link} href="/settings">`. It looks and presses like the button, and takes the props of what it renders.

### Changed

- The press that closes a menu, select, popover or action sheet no longer also presses what's under it, as in iOS. A swipe still scrolls, with the panel open, and the next press works at once. `absorb={false}` lets the press through as before, on `GlassMenu`, `GlassSelect` and `GlassPopover`, and in the engine's `bindMenu`, `bindSelect`, `bindPopover` and `anchorPopover`.

### Faster

- **Glass that scrolls inside a sheet keeps its picture** instead of being drawn again on every frame. In Safari, scrolling an app's sheet with 11 glass fields went from 71–73 fps to 120, with nothing repainted. In `GlassSheet`, where the page shows through, the fields take turns: under half of the drawing.
- A button on the page isn't drawn again because something scrolls in the sheet over it.

### Fixed

- Something hidden or fully transparent when the glass last read the page could stay missing from the glass over it once it showed (a sheet of your own, a banner, content fading in), until something larger changed.
- Glass in a sheet or panel that is `position: fixed` and scrolls itself showed the page behind the panel instead of the panel's own background, and went wrong as it scrolled. (With the scroller inside the fixed element it was right.)
- A button that a menu or select had opened over could keep a blurry picture of its glass after the menu closed, the one it had while it was small.

## 0.4.4

Menus, selects and popovers open with their real glass from the first frame, also on a busy phone. No API changes.

### Fixed

- A menu, select or popover opening on a busy phone no longer shows its glass as a stretched circle for a moment. It starts to grow once its first frame has been drawn, instead of being part open when you first see it, and its glass has its real shape from that frame on. Its rows come in with the glass instead of fading in after it.

### Faster

- Dark sheets, menus and selects use a quarter of the pixels they did for the page behind them, as light ones already do.
- A sheet's soft shadow no longer holds up Safari each time something opens over it. In dark mode, opening a select with a search field from a sheet drops 6 to 7 frames there instead of 10 to 12, and a plain select 1 instead of 3 to 5.

## 0.4.3

Selects with a search field open smoothly from a sheet, and a sheet stays put while you type in it. No API changes.

### Faster

- **A select or popover with a glass search field in it opens smoothly from a sheet.** In Safari an opening dropped about 45 frames and now drops 6 to 8, with 6 MB of drawing instead of 155. On the page itself, 47 MB is now 3.5.

### Fixed

- With a phone's keyboard up, a sheet over a page that scrolls itself stays where it is on the screen, and so does the list open from it. Both used to be carried off the top with the page.
- A field low in a sheet stays clear of the keyboard over such a page too, also when you step to it with the keyboard's arrows.

## 0.4.2

Menus and selects stay in place while the page scrolls or a phone's keyboard comes up, and show the bar they open from. No API changes.

### Fixed

- A menu opened from a header or other bar with a positive `z-index` shows that bar through its glass again. Since 0.4.1 it showed the page without it.
- The same for any sheet, popover or menu over a bar with something `fixed` or `sticky` inside it.
- A menu opened from a sticky header no longer trembles as the page scrolls under it, most visibly on iOS as the scroll changed direction.
- A menu or select left open while its button scrolled toward the top of the screen could shrink to about two rows when Safari's toolbars slid away. It keeps its height now.
- A menu, select or popover with a text field in it fits itself above a phone's keyboard, with the field and the first rows showing, and goes back to its button when the keyboard closes. Its last rows used to sit behind the keyboard. The field stays where it is as the list under it gets shorter.
- Typing in a field inside a menu or select went to the list, which jumped to the row starting with that letter. Now the field keeps what's typed, and the arrow keys lead from it into the rows.
- `hidden` on a `.lg-menu-item` hides it, and the arrow keys skip it.
- In iOS Safari, glass near the top of the screen could stop updating while the keyboard was up and the page had scrolled for it.

## 0.4.1

Glass in sheets, and around headers and tab bars, no longer repaints when nothing under it has changed. No API changes, and glass at rest looks as it did in 0.4.0.

### Faster

- **Sheets over a moving page,** in an app with a header and a tab bar: 24 → 67 fps in Safari on the page we measured, and 40 → 80 while the sheet opens. Bars are painted once and laid over the page's picture, instead of being painted into it again at every scroll position.
- **Glass inside a sheet costs nothing at rest.** Two glass fields side by side kept redrawing each other for as long as the sheet was open.
- **Selects and menus inside a sheet** no longer repaint every field around them. Opening one takes 10 MB of drawing instead of 122, an open one costs nothing (it kept redrawing before), and with the page moving underneath it runs at 51 fps instead of 17.
- **Pressing a button in a sheet** no longer repaints the glass around it on every frame. Tapping a select there cost 245 MB of drawing and now costs 8.
- **The first sheet, menu or select on a page opens nearly as smoothly as the next one.** Its shaders are compiled ahead of time, while the page is idle, and without holding the page up: the engine's own start took 250 ms in one go on a first visit in Safari, and now takes about 40.
- **Buttons that scroll under a header or tab bar** no longer repaint on every frame.

### Fixed

- Without React, a sheet's glass could keep showing the page as it was when the sheet opened, after the page had scrolled.
- Glass inside a sheet could blink while the page scrolled behind it.
- In a select or menu opened from a sheet, the sheet's own glass slid along with the page behind it.
- Holding or dragging a finger on an option of a select opened from a sheet dragged the sheet. The same went for menus, popovers and dialogs opened from one.
- A sheet being dragged, or still opening, was carried off if a script scrolled the page.
- The first menu to open on a page repainted all the glass on screen once.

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
