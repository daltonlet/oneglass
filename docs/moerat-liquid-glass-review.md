# Review: Moerat's Liquid Glass

What OneGlass takes from [unzoid/liquid-glass](https://github.com/unzoid/liquid-glass) ([`@moerat/liquid-glass`](https://www.npmjs.com/package/@moerat/liquid-glass), [demo](https://moerat.dev/liquid-glass)), read at `45812e5` (0.1.0) on 2026-12-22. MIT licensed (© Glass HQ, unzoid and ktiays). The code here is our own; if any of theirs is ever copied, their notice has to come with it. Its look, motion and automatic tone are the best of any library we've studied. Its API is not a reference: OneGlass stays simple.

## What it is

One WebGL 2 renderer in one worker draws every glass on the page. The page is captured to a display list, which the worker repaints on the GPU into one viewport-sized backdrop texture. Glass lives inside a required `GlassScene`. About 70 KB gzipped for the engine and 10 KB for React.

The backdrop is anchored to the viewport, so scrolling the page under fixed glass means repainting it. That suits a still picture on a desktop, and is why it slows down over complex pages and scrolling bodies. OneGlass's tiles are anchored to the document: ordinary scrolling sends a position, not pixels.

## Adopted

### 1. The blur

Theirs averages the backdrop over cells of about σ/2.5 (at most 4 CSS px), runs a separable Gaussian over the cells, and stays in the averaging gamma throughout, decoding once in the lens. Our cells were already the same size. The difference was in how they were filled: we took four samples a cell, which at 2× touch 16 of its 64 texels, so small text slipped between them.

Ours now samples every texel, and goes three steps further:

- **Every texel is converted before it's averaged.** Theirs mixes pairs of texels in the encoded color first, which darkens or lightens fine detail.
- **Cells belong to the scene, not the glass.** Content keeps its cells as it scrolls beneath, so the frost can't shimmer.
- **Cells are half floats.** Linear light in 8 bits bands in the darks.

Measured in Safari 26 at 2× over 14 px text, hairlines and saturated blocks, against a true Gaussian (`tests/frost_browser.py`; levels of 255; Chrome agrees within 0.4):

| Blur, gamma, page | Error (RMS): before | Moerat | Now      | Shimmer: before | Moerat | Now   |
| ----------------- | ------------------- | ------ | -------- | --------------- | ------ | ----- |
| 16, 2.2, light    | 4.98                | 2.23   | **0.32** | 1.32            | 0.29   | **0** |
| 16, 2.2, dark     | 14.89               | 4.29   | **0.34** | 2.65            | 0.82   | **0** |
| 10, 1.4, light    | 2.52                | 1.33   | **0.46** | 1.95            | 0.48   | **0** |
| 10, 0.8, dark     | 2.19                | 0.83   | **0.44** | 1.85            | 0.53   | **0** |
| 3, 2.2, light     | 5.21                | 2.27   | **0.33** | 1.03            | 0.77   | **0** |
| 1.5, 1.4, light   | 2.40                | 2.01   | **0.32** | 0.50            | 0.53   | **0** |

Error is against the Gaussian each material asks for. Shimmer is how far a still point's color moves, on average, while the glass scrolls over it in half-pixel steps. The Moerat column is their two shaders run in our test page, not their whole library.

Presets keep their numbers, but glass over dark, detailed content looks a little brighter than before, because the old blur lost the light in small text.

### 2. Keeping the frost between frames

Their `FrostCache` reuses a blur while the backdrop under it is unchanged. With cells anchored to the scene ours can do the same for glass that moves: while the tiles stay the same, a scrolling bar reads the frost it has, drawn with 64 px to spare in the direction of travel. At 3 px a frame 94% of frames keep it, at 12 px 79%. In Safari, a 680 × 56 lens at σ16 took 0.03 and 0.06 ms a frame against 0.25 before. A backdrop that changes every frame keeps nothing and costs about what it did (0.28 against 0.21 ms, within that run's noise).

### 3. Glass that adapts to its backdrop

`scheme: 'backdrop'`, one more value of an option we had, and the default for `regular` glass that holds its own content. From theirs: separate thresholds each way, leaning to the page's own scheme; the first reading at once; a later change only after 0.35 s; a crossfade of about half a second. Ours are in relative luminance (light page: dark below 0.09, light above 0.2; dark page: 0.18 and 0.36), measured by the tone sampler we had. Our own additions:

- Nearly clear glass has little veil to lean on, so it switches around the point where black and white text read equally well (0.14 and 0.24).
- A strong tint hides the backdrop, so the tint decides the ink.
- The ink crosses faster than the glass (0.2 s). Moving together they met at the same gray, and labels vanished for a moment.
- The element's `color-scheme` follows, so controls and glass inside it do too.

### 4. Starting shaders together

They begin compiling every program before waiting for any. Ours now does, and the programs only a tab bar or promoted layers need are compiled on first use. In Safari a fixed bar went from attach to live in 99 ms at the median, from 111 (8 loads each, alternating, from source).

### 5. Clear glass that stays readable

The tone sampler now reads fine detail and the shares of bright and dark along with luminance. `clear` glass holding content adds a veil away from its ink (at most 0.7) and up to σ3 of frost, eased in; over calm backdrops it adds nothing. The worst contrast between label and backdrop on `playground/adapt.html`, before and after:

| Page and backdrop              | Before | After |
| ------------------------------ | ------ | ----- |
| Dark page, white               | 1.00   | 3.95  |
| Dark page, dark text on white  | 1.37   | 3.74  |
| Dark page, light text on black | 1.00   | 7.11  |
| Light page, black              | 1.35   | 6.66  |
| Light page, dark text on white | 1.35   | 9.68  |

On dark pages, bright and photo backdrops still end between 3.7 and 4.3, under 4.5:1. More veil would reach it, and the glass would stop looking clear.

### 6. Neighbors adapt as one

Small glass (at most 88 px on its shorter side) in one row or within 16 px weighs its readings by area and takes one side. No group component: the engine finds neighbors by position.

### 7. Rim light from outside the edge

The `ambient` parameter tints the rim with bright color from up to 24 px outside the glass. On in `regular` and `clear`.

### 8. Motion from UiUi

- Lift (switch, slider, segmented): ζ.625 r.27 up, ζ.7 r.5 down, held at least 220 ms, with a small kick each way.
- Press by touch: 16 px of growth on compact glass, less on larger, with springs that follow the size. A mouse keeps Glisse's 6 px.
- A hover pill in segmented controls, for a mouse. The menu already had these numbers.

## Its Apple look, and its components

Read at `918891d` on 2026-12-23. There is no Apple preset by name: the look is its default material, `regular` and `clear` (`src/core/material.ts`), and its light (`lighting.glsl`).

**Most of the look is numbers our engine already takes.** Its face is the same curve as ours, `lift + gain·L − curve·L²`, with saturation after it. Written as our parameters, in our renderer, its `regular` is hard to tell from the original.

| `regular` | Frost | Lift  | Gain | Curve | Saturation | Frost gamma |
| --------- | ----- | ----- | ---- | ----- | ---------- | ----------- |
| Light     | σ10   | 0.502 | 0.55 | 0.06  | 1.2        | 1.4         |
| Dark      | σ10   | 0.118 | 0.83 | 0.405 | 1.3        | 0.8         |

What our parameters couldn't say then, and now can: a dark hairline _outside_ the edge, strongest on the sides and scaled by the backdrop's brightness (`outline`); continuous corners (`smoothing`); a circular lens profile for the bend (`dome`).

### Against Apple's own

This is where things stood on 2026-12-22. The presets have since been refitted to iOS 27.2 itself: see [apple-glass.md](apple-glass.md).

The same three pictures (busy color, dusk, black text on white) under SwiftUI's `glassEffect` in the iOS 27.2 Simulator and under each web version in Chrome, 144 px squares, no content. Mean color distance (CIE76) from native over the middle of `regular` glass:

|                                                                                       | Light | Dark |
| ------------------------------------------------------------------------------------- | ----- | ---- |
| Ours then (Glisse's iOS 26.1 numbers)                                                 | 9.0   | 20.0 |
| Moerat's numbers, in our renderer                                                     | 7.2   | 10.1 |
| Our curve fitted to native, scored on pictures it hadn't seen (calculated, not drawn) | 7.9   | 6.5  |

- **Dark `regular` is our weakest.** The gray veil removes the backdrop's color; native keeps it.
- **The light comes from straight above in iOS 27.** Ours is still lit from the upper left, which draws a white line down the right side that native doesn't have.
- **Native `clear` showed no color fringe,** and blurs text a little. Ours fringes strongly. Our face for `clear` is the closest of the three; theirs dims it.
- **Limits:** one size, three pictures, the Simulator. Three pictures are too few to fit the light side.

### Components

Its motion is plain springs, and its rows, sheets and dialogs are DOM and CSS. Only melting needs its renderer. The menu's opening springs are the ones we already use.

| What it does                                                                                                                      | Here                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Switch:** a drag changes its mind every 25 px, in either direction; the color has a slower spring of its own (r.68 on, r.4 off) | The color springs, taken. The side flips at half the travel, under the finger                                          |
| **Slider:** a flick carries on (0.099 s of its speed); past an end the rail stretches and thins                                   | Taken                                                                                                                  |
| **Selection:** no bounce, and the lens stays up until it's within 8 px of its place                                               | Taken for the segmented control (`selectionLift`); not yet for the tab bar                                             |
| **Tab bar:** the whole bar swells and leans under a press, and folds to one tab                                                   | Not yet                                                                                                                |
| **Menu rows:** icons, subtitles, checkmarks, headings, destructive items, a row of actions, submenus                              | All but the row of actions and submenus                                                                                |
| **Controls:** select, dialog, action sheet, popover, toolbar, page control, expanding search                                      | All but expanding search, sized and timed from iOS 27.2 rather than from theirs; a sheet as well                       |
| **Button melting into its menu:** the two shapes join as they part                                                                | iOS 27's menus open over their button, which shrinks and fades into the panel (`cover`). No second shape in the shader |

The thumbs' glass is fitted to iOS 27.2 as filmed in the Simulator, not to Moerat's: see [apple-glass.md](apple-glass.md).

## Next

1. **The iPhone experiment.** Their comments say WebKit copies every worker-owned canvas whenever the worker draws, and all of them when the page scrolls. `playground/canvas-cost.html` measures it. Desktop Safari 26.6 showed no cost at all: 120 fps with 12 idle canvases, still or scrolling, whoever owned them. If the phone differs, a smaller canvas for each bar would pay.
2. **The tab bar's press:** the bar swelling and leaning, and the lens staying up until it lands.
3. **Expanding search, submenus and a menu's row of actions.**

## Not taken

- **Drawing at 60 Hz on iOS.** Theirs paces glass at an even 60 with the display held at 120. Ours follows native scrolling at the display's rate, which is the point of it.
- **One canvas for all glass,** a viewport-sized backdrop, and the required scene component.
- **Melted groups** (glass shapes merging). Beautiful, but it needs a container and a second set of concepts.

## Who it credits

- [Glass HQ's Liquid Glass](https://github.com/Glass-HQ/liquid-glass), whose renderer it builds on.
- ktiays, whose [UiUi](https://github.com/ktiays/UiUi), [Respring](https://github.com/ktiays/Respring) and [IPR](https://github.com/ktiays/IPR) its control motion and optics adapt.
- Its source also uses techniques from Rida's Safari article, and its demo site adapts Andrew Prifer's [progressive-blur](https://github.com/AndrewPrifer/progressive-blur).
