# Glass tab bar, switch, and slider

What Rida's demo and the repository's Aave port do for each control, and what this library needs to build them. Rida's numbers come from the supplied bundles in `reference/rida` (the current generation is `glass.worker-n1Xv3PKW.js`, `qr-image-CGIoLLUl.js`, `switch-step-OuiNP24O.js`, `dock-*.js`, `lens-deform-*.js`, `stretch-DxR6UtCl.js`). Springs use `{dampingRatio ζ, response r}` with ω = 2π/r. Lengths are CSS pixels.

## What all three share

- **Transparent native controllers.** In Rida's demo the visible control is drawn entirely in WebGL. The page holds a transparent element per control: a horizontal scroll-snap container per tab slot, and a scrollable `role="switch"` element for the switch. Native scrolling supplies drag, momentum, and accessibility. Pointer, Space, and Enter handling sits on the same element.
- **A lift machine.** States are resting, rising, peaked or waiting, and falling. A release during the rise waits until the lift peaks (≥ 0.99) and then falls. The switch also holds the lift for 170 ms after release.
- **The lens appears with the lift.** Refraction, magnification, and the clear-glass look scale with lift; at rest the thumb or tab pill is opaque or absent. `clear = smoothstep(0.05, 0.6, lift)`.
- **Velocity squash and stretch** (`lens-deform`). Smoothed speed / 1600 px/s sets a target up to 0.275. Spring ζ0.45 r0.28, plus a kick on deceleration. Shape is clamped to [−0.25, 0.375]; scaleX = 1 + shape and scaleY = 1/(1 + shape), so area is preserved.
- **Rubber band toward the finger** (`stretch`). The pull past the edge is `(1 − 1/(d·resistance/limit + 1))·limit` per axis. The shape widens along the pull and narrows across it. On the tab bar the limit is 5 and the resistance 0.12.

## Tab bar

- **Layout:** bar 66 tall, pill 57 tall, slot face 1.102 × slot pitch. The search circle (66) sits 7.33 away, and the two merge with a smooth minimum as the gap closes.
- **Input:** each slot's scroll-snap container converts `scrollLeft` into a thumb position. A drag starts after 0.5 device pixels of travel. Release snaps to the nearest tab with no momentum projection.
- **Springs:**

  | Motion | Spring |
  | --- | --- |
  | Lift rise | ζ1 r0.25 |
  | Lift fall | ζ1 r0.2, clamped |
  | Tap to tab | ζ0.8 r0.45 |
  | Snap | ζ1 r0.3 |
  | Follow during drag | ζ0.75 r0.3 |
  | Bar grow | ζ0.62 r0.33, to 1.047 × 1.073 |

- **Lens:** grows to 1.5× while lifted, so it is taller than the bar. It magnifies 1.107×, with a 36 px bevel, falloff 8, a −11.5 px inward pull, and a 2.6 px fringe. This is the `magnifier` preset.
- **What the lens refracts:** the lens refracts the rendered bar, not the page. Rida re-evaluates the bar's backdrop, frost, tone, selected pill, and glyphs at the displaced coordinate inside the same shader.
- **Labels:** labels and icons are an RG coverage texture rasterized at 1.5× and mipmapped. R holds outline glyphs and G holds filled glyphs. Under the lens or pill the filled channel shows; elsewhere the outline does.

**Needed here**
- A *layered* lens: one lens that samples another glass surface plus a glyph layer instead of the page. Today each lens samples only the reconstructed page.
- A two-channel glyph texture and a pill pass.
- The lift machine, deform, and stretch.
- Scroll-snap controllers.
- Optionally the smooth-minimum merge between two shapes, which needs both shapes in one surface.

## Switch

- **Per-mode values:**

  | | light | dark |
  | --- | --- | --- |
  | Track off / on | rgb(197,197,199) / rgb(52,199,89) | rgb(90,90,94) / rgb(48,209,88) |
  | Held shadow | 0.1 opacity, 4.5 radius, offset 6 | 0.4 opacity, 5 radius, offset 5 |

- **Thumb geometry:** 37 × 24 at rest, 59 × 39.3 held.
- **Lift:** rise ζ0.5 r0.19 (bouncy), fall ζ1 r0.35 (clamped). The tint between off and on uses ζ1 r0.45.
- **Thumb motion:** exponential smoothing with τ = 78 ms, not a spring. Past the ends it rubber-bands by `10.5·(1 − e^(−|over|/45))`.
- **Flips:** a flip happens after 18 px of drag, then 13 px back (hysteresis). A tap without a flip toggles.
- **Lens:**
  - Magnification is different per axis: 1.18× horizontally by 1.30× vertically (`centerScale` 0.85, 0.77).
  - It fades in over 6 px from the edge, with an 8 px inward rim pull concentrated in a 1.5 px band.
  - On top of that: a white wash of 0.1, a side edge shade of 0.09, a top and bottom glint of 0.6 within 2.5 px, and a 0.25 hairline.
- **Backdrop:** analytic. Rida draws the track capsules in the shader, so the switch needs no backdrop capture.

**Needed here**
- Per-axis `magnify`; it is a single value now.
- A material transition driven by lift: opaque thumb color to clear glass, which interpolates two materials.
- The lift machine.
- A scrollable controller.
- For the Aave look:
  - a squish spring (stiffness 180, damping 14, target ≤ 0.35, applied as W(1 − 0.2s) × H(1 + 0.4s));
  - an expand to 1.5× over 0.32 s with `cubic-bezier(0.22, 1.15, 0.36, 1.06)`;
  - a tint that goes from opaque white with a 4 px frost to clear while pressed.

## Slider

Rida's bundles contain no slider. The closest control is the non-interactive scroll tracker beside the contents button:
- **Groove:** 6 tall, drawn in the shader. Fill and groove colors are per mode.
- **Glass:** clear material by default (the `clear` preset: refraction 0.9375, aberration 0.22, no frost). An option crossfades it to the bar's milky material over ζ1 r0.45.

The Aave port's slider thumb is a lens:
- **Lens:** 180 × 120 with a 30 radius, chroma 0.65, scale 0.06, dome 5, and specular 1.5. Light-mode overrides set scale 0.1, specular rotation 30, and an edge highlight of 1.
- **Track:** the refraction target is the track itself.
- **Motion:** the same squish and expand motion as its switch.

**Needed here**
- The same lift machine and squish.
- A thumb lens whose backdrop is the track. The existing generic lens path already handles this, since the track is ordinary DOM.
- A material transition on press.

## Status in this library

**Since the `apple-glass` branch** the switch and slider take their sizes, colors, lift and thumb looks from Kelvin Zhang's [Glisse](https://glisse.kelvinzhang.com) (iOS 26 measurements): a 62.1 × 26 switch with a 36.8 × 23.2 thumb growing ×1.386, `controlLift` (ζ0.89 r0.14), an overdamped thumb and color spring, a flip at half the travel; a 40 px slider with a 36 × 24 thumb growing ×1.667. Rida's numbers above stay as the reference they were. The segmented control, buttons, stepper, fields, checkbox, radio, progress and spinner are new, and `bindPress` gives any glass Apple's press. Their specs are in CLAUDE.md ("Control specs").

**Done** (Rida's generation)
- **[motion.ts](../packages/oneglass/src/motion.ts):**
  - `Spring`: Rida's model, integrated in closed form, with an optional clamp.
  - `liftMachine` with the `tabLift` and `switchLift` specs (peak wait and dwell).
  - `deform`, his velocity squash and stretch.
  - `rubberBand` and the switch's `softLimit`.
  - `animator`, which drives any of these from animation frames.
- **[material.ts](../packages/oneglass/src/material.ts):**
  - `magnifyY`, for magnification that differs per axis.
  - `mixMaterial(from, to, t)`: numbers interpolate linearly and the tint color interpolates in RGB.
- **[controls.ts](../packages/oneglass/src/controls.ts):** `bindSwitch` and `bindSlider` take an optional `{ lens, rest, held, grow, lift }`.
  - On press the thumb lifts: switch lift springs, about 1.5× growth, and a stronger shadow through the `--lift` custom property.
  - As it lifts, it clears from `thumbRest` (opaque white) to `thumbHeld` (Rida's 1.18 × 1.30 magnifying lens with an inward rim pull).
  - It squashes with speed.
  - The switch thumb follows Rida's 78 ms smoothing, with a soft overshoot past the ends. It flips at 18 px and returns at 13 px, and `data-on` tracks the live state during a drag.
  - The slider glides between keyboard steps on his follow spring, tracks the pointer while held, and rubber-bands past either end.
  - The React `GlassSwitch` and `GlassSlider` pass their lens through the new `GlassLens` `lensRef` prop.

- **Layered surface** ([optics.ts](../packages/oneglass/src/optics.ts)): a fixed lens with `overflow` renders its glass into a layer. A composite pass draws the platter and the RG glyph texture over it. Inside the lifted lens it re-evaluates all of that at refracted coordinates: magnification, inward rim pull, and dispersion. It switches to the filled glyphs and casts a soft shadow. Shared GLSL chunks (`roundedBox`, `applyTone`, `applyFinish`) keep the bar and the lens on one material model.
- **Tab bar** ([tab-bar.ts](../packages/oneglass/src/tab-bar.ts)):
  - Geometry: Rida's 66-point bar, a 57-point platter, 1.102 platter-to-slot ratio, and 25-point icons over 10.5-point labels.
  - Glyphs rasterized at 1.5× device scale.
  - Springs: tap ζ0.8 r0.45, snap ζ1 r0.3, follow ζ0.75 r0.3.
  - The `tabLift` machine, with the lens growing to 1.5×, refraction ramping with bend = (grow − 1) / 0.41, and velocity squash.
  - The platter fades as the lens lifts; the lens rubber-bands past the end tabs.
  - Demo: [playground/tabbar.html](../playground/tabbar.html). Test: [tabbar_browser.py](../tests/tabbar_browser.py).

- **Native-scroll input for the tab bar:** a transparent `overflow-x` scroll-snap controller covers the bar. It has one stop per tab pitch, either side of a central base. Touch scrolls it natively, and the lens follows `slotLeft(origin) + (scrollAtStart − scrollLeft)` on Rida's follow spring. When the scroller settles, the tab under the lens is selected and the controller returns to its base. Touch events track the gesture, because WebKit cancels the pointer once native scrolling begins. Updates run on the phase-locked sampler and are deduplicated and capped at 120 per second. In macOS Safari, layer updates went out every 7–9 ms while `requestAnimationFrame` ran at 64 Hz.
- **Multiple fixed lenses per engine,** each with its own surface and tiles and a shared display list.
- **`refreshBoost`** ([motion.ts](../packages/oneglass/src/motion.ts)): a one-pixel compositor animation, reference-counted, held while a control animates.

**Still open**
1. **Device measurement.** The 120 Hz path needs confirming on a ProMotion iPhone with real touch: Low Power Mode off, and Limit Frame Rate off. Programmatic smooth scrolling of an element in macOS Safari advances at about 60 Hz, so this Mac can't show it. The switch still uses pointer events; Rida gives it a scrollable controller too.
2. **Shape merging.** A smooth minimum between the bar and the search circle, the bar's own press growth (1.047 × 1.073), and a touch light or spot.

