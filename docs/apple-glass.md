# Apple's glass, measured

What `regular`, `clear` and `field` are fitted to: SwiftUI's own `glassEffect` in iOS 27.2 (iPhone 17 Pro Max simulator), measured on 2026-12-23 over flat colors, hard steps moved a point at a time, ramps and text, at 28 to 240 pt, light and dark. `tests/native/compare.py` draws Apple's glass and ours over the same pictures and prints how far apart they are.

Sizes below are the glass's shorter side.

## How close it is

Mean color distance (CIE76; about 2 is just noticeable) over six pictures not used for fitting, eleven pieces of glass each, light, dark and clear:

|                         | Whole piece | Middle | Outer 4 px |
| ----------------------- | ----------- | ------ | ---------- |
| 0.3.0 (Glisse's iOS 26) | 13.3        | 11.9   | 17.6       |
| Now                     | 3.8         | 1.6    | 11.2       |

Much of what's left at the edge is place, not look: our hairline takes 0.83 px of the element's box, Apple's lies outside it, so our edge sits that much further in.

## What it's made of

**Two layers.** Regular glass isn't one blur. It's a wide frost (σ 14 to 18) that lies flat, with a share of the backdrop bent through the rim and laid over it (`clarity`). In a button that layer is sharp, so text behind it stays faintly legible; in a panel it has a blur of its own. Clear glass is the bent layer alone, at σ 1.3. A material that sets its own `blur` leaves the second layer out, unless it sets `clarity` too: asked for a blur of 20, glass with words still showing through it reads as broken.

| Size | Light: share, frost σ, layer σ | Dark: share, frost σ, layer σ |
| ---- | ------------------------------ | ----------------------------- |
| 44   | 0.30, 14, 0.2                  | 0.26, 14.5, 0.2               |
| 64   | 0.34, 14.5, 0.3                | 0.23, 14.1, 0.2               |
| 96   | 0.37, 16.9, 2.3                | 0.17, 14.4, 1.0               |
| 144  | 0.43, 18.6, 5.0                | 0.13, 16, 2.2                 |
| 200  | 0.41, 17.4, 5.7                | 0.10, 15.8, 2.7               |

**Tone.** Not a veil of white or gray: a curve on luminance that keeps the color, which our `lift`, `gain`, `curve` and `saturation` reproduce to within a level or three of 255.

|               | lift  | gain  | curve | saturation | Misses by |
| ------------- | ----- | ----- | ----- | ---------- | --------- |
| Light, button | 0.518 | 0.507 | 0.032 | 0.93       | 0.2       |
| Light, panel  | 0.531 | 0.59  | 0.12  | 1.0        | 0.7       |
| Dark, button  | 0.122 | 1.008 | 0.411 | 1.14       | 1.6       |
| Dark, panel   | 0.113 | 0.993 | 0.634 | 1.04       | 2.6       |
| Clear, any    | 0.125 | 0.955 | 0     | 1.06       | 0.2       |

Up to 64 pt it's one look and from about 110 (dark) or 136 (light) another, with an even change between: `GlassPreset.large`. Clear glass is the same in light and dark, at every size. `.buttonStyle(.glass)` is regular glass at its size, which is what `field` is.

**Bend.** The slope of a round dome, `amount · (1 − √(1 − x²))` with x from 0 inside to 1 at the edge (`dome`), and no color fringe. Regular's rim is ¼ of the size (at most 20 pt) and bends by ½ (at most 60); clear's is 0.36 (20) and 0.6 (60).

**Light.** From straight above, with an equal gleam along the bottom and none on the sides, and a faint sheen some 6 pt deep. Clear glass gleams about three times as brightly as regular. Color beside the glass doesn't light its rim, so `ambient` is off in these presets.

**Hairline.** A dark line fading over 0.83 pt just outside the glass, strongest along the sides, absent from the top and bottom (light regular glass keeps about a third there). It fades as the page brightens, from 0.9 over black to 0.3 over white, but stays where the glass is darker than its page.

**Shape.** Continuous corners (`smoothing: 1`).

**Tint.** A color from `.tint()` replaces the glass's own, but in light and clear glass it keeps about 40% of the backdrop's light and dark (`tintShade`).

**Shadow.** Regular glass casts one, clear doesn't: on white, a 144 pt panel darkens the page 4 pt away by 13 levels at its sides and 17 below, a 44 pt button by 3. It's left to CSS. Fitted as a `box-shadow` on white, each to within 0.3 of a level:

| Size         | `box-shadow`                   |
| ------------ | ------------------------------ |
| 44 (capsule) | `0 8px 4px rgb(0 0 0 / 0.012)` |
| 100          | `0 8px 16px rgb(0 0 0 / 0.05)` |
| 150          | `0 8px 32px rgb(0 0 0 / 0.11)` |

## The controls' glass

Filmed in the same simulator while held, frame by frame, and fitted by eye and by measuring edges (so less exact than the glass above):

| Control           | At rest                | Held           | What the lens does                                                                     |
| ----------------- | ---------------------- | -------------- | -------------------------------------------------------------------------------------- |
| Switch            | 63 × 28, thumb 37 × 24 | 58 × 38.3      | The track shows smaller through the thumb, and flares out again at the rim             |
| Slider            | Thumb 37 × 24          | 57.4 × 37.2    | The rail runs straight through and flares at the rim                                   |
| Segmented control | The segment            | 24 × 16 larger | Labels are full size in the middle and roll in at the ends, with a slight color fringe |

A lifted thumb floats above the page. Toward its rim it shows what lies further out (`elevation`), and the rim's own bend (`refraction`) comes on top. On a plain page its body comes from soft shading under the lit edge (`shoulder`).

What opens over the page, in points:

| Panel        | Size                                                                                        | Motion                                                    |
| ------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Alert        | 320 wide, corners about 34                                                                  | Settles from 1.2 times its size as it fades in, ζ1 r0.275 |
| Sheet        | 8 from the edges, grabber 58 × 4, corners 38 at the top; at the bottom, the screen's less 8 | Slides up, ζ1 r0.345                                      |
| Action sheet | 240 wide, corners 35, over the pressed button                                               | Grows out of the button, as the menu does                 |
| Menu         | 250 wide                                                                                    | Opens over its button, which melts into it                |

### A sheet's bottom corners

Measured on 2026-12-26 with a SwiftUI sheet in the simulators of iOS 27.2, against the screen's own mask.

| Phone       | Screen's corner            | Sheet's bottom corner                    |
| ----------- | -------------------------- | ---------------------------------------- |
| 17 Pro Max  | 62                         | 54                                       |
| 17e         | 47.33                      | 39                                       |
| 12 mini     | 44                         | 36                                       |
| SE (3rd)    | square                     | 20                                       |
| Duo, closed | 8 at the hinge, 59 outside | 8, about 51                              |
| Duo, open   | 55                         | 38: it's 653 wide, away from the corners |

- So they're the screen's less the 8 the sheet stands off, and never under 8. The top ones are 38 on all of them.
- The gap to the bezel on a 17 Pro Max: Apple's sheet 6.8 to 8.2 px round the corner. Ours, in a home screen app, 8.7 to 9.4, measured to the glass itself, which starts 0.83 px inside its element. At 38 it would run from 1.2 to 7.7.
- No browser tells a page how round the screen is, and the user agent only says "iPhone". `screen-corners.ts` goes by the screen's size, with the radii from Xcode's device profiles (`tests/native/corners.py` compares them).
- `navigator.standalone` says whether the page reaches the bottom of the screen. The safe area doesn't: it's 0 in a home screen app without `viewport-fit=cover`, though the page still reaches the bottom.
- When a Duo is folded, `resize` can come 150–500 ms before what's fixed is laid out for the new width (`onLateLayout` in `viewport.ts`), and unfolded, `screen` still gives the closed size.
- Left at 38: Android (its apps can ask, its web pages can't), and phones newer than the table. An iPhone with Display Zoom on gives another size, so it keeps 38 or gets the radius of the phone that has that size (not checked). A size that two phones share gets a radius in between, under 1 px off.

## Known differences

- The lifted thumbs were compared by eye against film, in light and dark; there's no number for how far apart they are.

- Saturated yellows and oranges under dark glass come out more vivid than Apple's (up to 27 levels in blue).
- Clear glass's gleam grows with the brightness behind it; ours adds the same light everywhere.
- Gray tints come out darker than Apple's (up to 32 levels), reds a little less pure over black.
- Our capsules have round ends. Apple's are continuous too, so their sides start to curve a little earlier.
- Apple's pressed glass wasn't measured: the simulator's press never reached the test app. The `pressed` states are our earlier ones, redone for the new tones.
- All of it comes from the simulator, not a phone.
